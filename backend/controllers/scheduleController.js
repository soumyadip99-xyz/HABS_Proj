const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validators');
const { todayStr, dayOfWeek, toMinutes } = require('../utils/dates');
const { getDoctorSlots, validateSchedule, replaceSchedule } = require('../services/slotService');
const availability = require('../services/availabilityService');
const notifications = require('../services/notificationService');

// ============================================================ public
// GET /api/schedules/:doctorId  (public) - weekly working hours
exports.weekly = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.doctorId, 'doctor id');
  const [rows] = await db.query(
    'SELECT day_of_week, start_time, end_time FROM doctor_schedules WHERE doctor_id = ? AND is_active = 1 ORDER BY day_of_week',
    [id]
  );
  res.json({ schedule: rows });
});

// GET /api/schedules/:doctorId/slots?date=YYYY-MM-DD  (public) - availability for one date
exports.slots = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.doctorId, 'doctor id');
  const date = req.query.date;
  if (!v.isValidDate(date)) throw new ApiError(400, 'Please provide a valid date (YYYY-MM-DD)');
  if (date < todayStr()) throw new ApiError(400, 'Past dates cannot be booked');
  const result = await getDoctorSlots(db, id, date);
  res.json({ date, ...result });
});

// GET /api/schedules/:doctorId/availability?days=14  (public) - one entry per day with free-slot counts
exports.availability = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.doctorId, 'doctor id');
  const days = Math.min(Math.max(parseInt(req.query.days, 10) || 14, 1), 60);
  const [d] = await db.query('SELECT id FROM doctors WHERE id = ? AND is_active = 1', [id]);
  if (!d.length) throw new ApiError(404, 'Doctor not found');
  res.json({ days: await availability.calendar(db, id, days) });
});

// GET /api/schedules/holidays  (public) - upcoming hospital holidays
exports.holidays = asyncHandler(async (req, res) => {
  const [rows] = await db.query('SELECT id, holiday_date, name FROM hospital_holidays WHERE holiday_date >= ? ORDER BY holiday_date LIMIT 200', [todayStr()]);
  res.json({ holidays: rows });
});

// ============================================================ shared helpers for changes that can clash with bookings
const ACTIVE = ['Pending', 'Confirmed'];

const activeAppointments = async (conn, doctorId, from, to = null) => {
  const [rows] = await conn.query(
    `SELECT a.id, a.appointment_date, a.appointment_time, a.status, pu.name AS patient_name
     FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN users pu ON pu.id = p.user_id
     WHERE a.doctor_id = ? AND a.appointment_date >= ? ${to ? 'AND a.appointment_date <= ?' : ''} AND a.status IN (?)
     ORDER BY a.appointment_date, a.appointment_time`,
    to ? [doctorId, from, to, ACTIVE] : [doctorId, from, ACTIVE]
  );
  return rows;
};

// An existing booking no longer fits a new weekly schedule if that weekday is off, it is outside the hours,
// or it does not line up with the new slot grid (which could otherwise allow overlapping bookings).
const outsideSchedule = (appt, schedule, duration) => {
  const day = schedule.find((s) => s.day_of_week === dayOfWeek(appt.appointment_date));
  if (!day) return true;
  const m = toMinutes(appt.appointment_time);
  const start = toMinutes(day.start_time);
  return m < start || m + duration > toMinutes(day.end_time) || (m - start) % duration !== 0;
};

const readAffected = (value) => {
  if (value === undefined || value === null || value === '') return null;
  if (!['keep', 'cancel'].includes(value)) throw new ApiError(400, '"affected" must be "keep" or "cancel"');
  return value;
};

// Nothing is changed until the doctor says what should happen to the bookings that would be affected.
const conflictError = (conflicts, what) =>
  new ApiError(409, `${conflicts.length} existing appointment${conflicts.length === 1 ? '' : 's'} would be affected by this ${what}. Choose what should happen to them`, 'CONFLICTS', {
    count: conflicts.length,
    appointments: conflicts.slice(0, 10).map((a) => ({ id: a.id, date: a.appointment_date, time: a.appointment_time, status: a.status, patient: a.patient_name })),
  });

const cancelAll = async (conn, conflicts) => {
  if (!conflicts.length) return;
  await conn.query("UPDATE appointments SET status = 'Cancelled' WHERE id IN (?)", [conflicts.map((a) => a.id)]);
};
const notifyCancelled = async (conflicts) => {
  for (const a of conflicts) await notifications.appointmentEvent(a.id, 'Cancelled', 'doctor');
};

// ============================================================ doctor: own weekly schedule
// GET /api/schedules/me
exports.mine = asyncHandler(async (req, res) => {
  const [rows] = await db.query(
    'SELECT day_of_week, start_time, end_time FROM doctor_schedules WHERE doctor_id = ? AND is_active = 1 ORDER BY day_of_week',
    [req.user.doctorId]
  );
  const [[d]] = await db.query('SELECT slot_duration_minutes FROM doctors WHERE id = ?', [req.user.doctorId]);
  res.json({ schedule: rows, slotMinutes: d.slot_duration_minutes });
});

// PUT /api/schedules/me   { schedule: [...], affected?: 'keep' | 'cancel' }
// The slot length is NOT changeable here (only the administrator can), because changing it would shift every slot
// and could create overlapping bookings.
exports.updateMine = asyncHandler(async (req, res) => {
  const doctorId = req.user.doctorId;
  const b = req.body || {};
  const schedule = validateSchedule(b.schedule);
  const affected = readAffected(b.affected);
  const [[d]] = await db.query('SELECT slot_duration_minutes FROM doctors WHERE id = ?', [doctorId]);

  const upcoming = await activeAppointments(db, doctorId, todayStr());
  const conflicts = upcoming.filter((a) => outsideSchedule(a, schedule, d.slot_duration_minutes));
  if (conflicts.length && !affected) throw conflictError(conflicts, 'schedule change');

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await replaceSchedule(conn, doctorId, schedule);
    if (affected === 'cancel') await cancelAll(conn, conflicts);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
  if (affected === 'cancel') await notifyCancelled(conflicts);
  res.json({
    message: 'Your schedule was updated',
    cancelled: affected === 'cancel' ? conflicts.length : 0,
    kept: affected === 'keep' ? conflicts.length : 0,
  });
});

// ============================================================ doctor: leave / time off
// GET /api/schedules/me/time-off   (current and upcoming)
exports.listOff = asyncHandler(async (req, res) => {
  const [rows] = await db.query(
    'SELECT id, start_date, end_date, reason FROM doctor_time_off WHERE doctor_id = ? AND end_date >= ? ORDER BY start_date',
    [req.user.doctorId, todayStr()]
  );
  res.json({ timeOff: rows });
});

const toUtc = (str) => { const [y, m, d] = str.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const daysBetween = (a, b) => Math.round((toUtc(b) - toUtc(a)) / 86400000);

// POST /api/schedules/me/time-off   { start_date, end_date, reason?, affected?: 'keep' | 'cancel' }
exports.addOff = asyncHandler(async (req, res) => {
  const doctorId = req.user.doctorId;
  const b = req.body || {};
  v.requireFields(b, ['start_date', 'end_date']);
  if (!v.isValidDate(b.start_date) || !v.isValidDate(b.end_date)) throw new ApiError(400, 'Please choose valid dates');
  if (b.start_date < todayStr()) throw new ApiError(400, 'Leave cannot start in the past');
  if (b.end_date < b.start_date) throw new ApiError(400, 'The last day cannot be before the first day');
  if (daysBetween(b.start_date, b.end_date) > 365) throw new ApiError(400, 'Leave can be at most one year long');
  if (b.reason !== undefined && b.reason !== null && typeof b.reason !== 'string') throw new ApiError(400, 'Reason must be text');
  const reason = (b.reason || '').trim() || null;
  if (reason && reason.length > 200) throw new ApiError(400, 'Reason can be at most 200 characters');
  const affected = readAffected(b.affected);

  const [overlap] = await db.query('SELECT id FROM doctor_time_off WHERE doctor_id = ? AND start_date <= ? AND end_date >= ?', [doctorId, b.end_date, b.start_date]);
  if (overlap.length) throw new ApiError(409, 'You already have leave that overlaps these dates');

  const conflicts = await activeAppointments(db, doctorId, b.start_date, b.end_date);
  if (conflicts.length && !affected) throw conflictError(conflicts, 'leave');

  const conn = await db.getConnection();
  let id;
  try {
    await conn.beginTransaction();
    const [r] = await conn.query('INSERT INTO doctor_time_off (doctor_id, start_date, end_date, reason) VALUES (?, ?, ?, ?)', [doctorId, b.start_date, b.end_date, reason]);
    id = r.insertId;
    if (affected === 'cancel') await cancelAll(conn, conflicts);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
  if (affected === 'cancel') await notifyCancelled(conflicts);
  res.status(201).json({
    message: 'Leave added. Patients can no longer book you on these dates',
    id,
    cancelled: affected === 'cancel' ? conflicts.length : 0,
    kept: affected === 'keep' ? conflicts.length : 0,
  });
});

// DELETE /api/schedules/me/time-off/:id   (own leave only)
exports.removeOff = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.id);
  const [r] = await db.query('DELETE FROM doctor_time_off WHERE id = ? AND doctor_id = ?', [id, req.user.doctorId]);
  if (!r.affectedRows) throw new ApiError(404, 'Leave entry not found');
  res.json({ message: 'Leave removed. Your normal schedule applies again on those dates' });
});

// ============================================================ admin: hospital holidays
// POST /api/schedules/holidays   { date, name }
exports.addHoliday = asyncHandler(async (req, res) => {
  const b = req.body || {};
  v.requireFields(b, ['date', 'name']);
  if (!v.isValidDate(b.date)) throw new ApiError(400, 'Please choose a valid date');
  if (b.date < todayStr()) throw new ApiError(400, 'A holiday cannot be in the past');
  if (typeof b.name !== 'string') throw new ApiError(400, 'Holiday name must be text');
  const name = b.name.trim();
  if (name.length < 2 || name.length > 120) throw new ApiError(400, 'Holiday name must be 2 to 120 characters');
  let id;
  try {
    const [r] = await db.query('INSERT INTO hospital_holidays (holiday_date, name) VALUES (?, ?)', [b.date, name]);
    id = r.insertId;
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new ApiError(409, 'A holiday is already set on this date');
    throw err;
  }
  const [[c]] = await db.query('SELECT COUNT(*) AS n FROM appointments WHERE appointment_date = ? AND status IN (?)', [b.date, ACTIVE]);
  res.status(201).json({
    message: 'Holiday added. Patients can no longer book on this date',
    id,
    existing_appointments: Number(c.n), // not cancelled automatically - the hospital decides what to do with them
  });
});

// DELETE /api/schedules/holidays/:id
exports.removeHoliday = asyncHandler(async (req, res) => {
  const [r] = await db.query('DELETE FROM hospital_holidays WHERE id = ?', [v.toId(req.params.id)]);
  if (!r.affectedRows) throw new ApiError(404, 'Holiday not found');
  res.json({ message: 'Holiday removed' });
});

// PUT /api/schedules/:doctorId  (admin) - replace weekly schedule
exports.replace = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.doctorId, 'doctor id');
  const schedule = validateSchedule((req.body || {}).schedule);
  const [d] = await db.query('SELECT id FROM doctors WHERE id = ?', [id]);
  if (!d.length) throw new ApiError(404, 'Doctor not found');
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await replaceSchedule(conn, id, schedule);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
  res.json({ message: 'Schedule updated' });
});

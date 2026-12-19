const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validators');
const { todayStr, nowMinutes, toMinutes, normalizeTime } = require('../utils/dates');
const { getDoctorSlots } = require('../services/slotService');
const notifications = require('../services/notificationService');

const SELECT = `
  SELECT a.id, a.patient_id, a.doctor_id, a.appointment_date, a.appointment_time, a.reason, a.status,
         a.doctor_note, a.created_at, a.updated_at,
         EXISTS (SELECT 1 FROM prescriptions rx WHERE rx.appointment_id = a.id) AS has_prescription,
         (SELECT rv.rating FROM reviews rv WHERE rv.appointment_id = a.id) AS review_rating,
         pu.name AS patient_name, pu.email AS patient_email, pu.phone AS patient_phone,
         p.gender AS patient_gender, p.date_of_birth AS patient_dob, p.blood_group AS patient_blood_group,
         du.name AS doctor_name, d.specialization, d.consultation_fee, dep.name AS department_name
  FROM appointments a
  JOIN patients p ON p.id = a.patient_id
  JOIN users pu ON pu.id = p.user_id
  JOIN doctors d ON d.id = a.doctor_id
  JOIN users du ON du.id = d.user_id
  JOIN departments dep ON dep.id = d.department_id`;

const fetchOne = async (id) => {
  const [rows] = await db.query(`${SELECT} WHERE a.id = ?`, [id]);
  return rows[0];
};

// ---------------------------------------------------------------- patient
// POST /api/appointments
exports.create = asyncHandler(async (req, res) => {
  const b = req.body || {};
  v.requireFields(b, ['doctor_id', 'appointment_date', 'appointment_time']);
  const doctorId = v.toId(b.doctor_id, 'doctor id');
  const date = b.appointment_date;
  if (!v.isValidDate(date)) throw new ApiError(400, 'Invalid appointment date');
  if (!v.isValidTime(b.appointment_time)) throw new ApiError(400, 'Invalid appointment time');
  const time = normalizeTime(b.appointment_time);
  const reason = v.clean(b.reason) || null;
  if (reason && reason.length > 500) throw new ApiError(400, 'Reason can be at most 500 characters');

  if (date < todayStr()) throw new ApiError(400, 'Past dates cannot be booked');
  if (date === todayStr() && toMinutes(time) <= nowMinutes()) throw new ApiError(400, 'That time has already passed');

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // Lock the doctor row so two patients cannot book the same doctor at the same moment.
    const [doc] = await conn.query('SELECT id FROM doctors WHERE id = ? AND is_active = 1 FOR UPDATE', [doctorId]);
    if (!doc.length) throw new ApiError(404, 'Doctor not found or not available');

    // Backend re-checks working hours + availability before saving.
    const { working, slots, reason: blocked } = await getDoctorSlots(conn, doctorId, date, { forUpdate: true });
    if (!working) {
      const why = { holiday: 'The hospital is closed on this date', leave: 'The doctor is on leave on this date' }[blocked] || 'The doctor does not work on this day';
      throw new ApiError(400, why);
    }
    const slot = slots.find((s) => s.time === time);
    if (!slot) throw new ApiError(400, "This time is outside the doctor's working hours");
    if (slot.booked) throw new ApiError(409, 'Sorry, this slot was just booked. Please choose another time');

    const [clash] = await conn.query(
      `SELECT id FROM appointments WHERE patient_id = ? AND appointment_date = ? AND appointment_time = ?
       AND status IN ('Pending','Confirmed')`,
      [req.user.patientId, date, time]
    );
    if (clash.length) throw new ApiError(409, 'You already have an appointment at this date and time');

    const [r] = await conn.query(
      'INSERT INTO appointments (patient_id, doctor_id, appointment_date, appointment_time, reason) VALUES (?, ?, ?, ?, ?)',
      [req.user.patientId, doctorId, date, time, reason]
    );
    await conn.commit();
    await notifications.appointmentEvent(r.insertId, 'booked', 'patient');
    res.status(201).json({ message: 'Appointment booked. Waiting for doctor confirmation', appointment: await fetchOne(r.insertId) });
  } catch (err) {
    await conn.rollback();
    // The UNIQUE key is the last line of defence against double booking.
    if (err.code === 'ER_DUP_ENTRY') throw new ApiError(409, 'Sorry, this slot was just booked. Please choose another time');
    throw err;
  } finally {
    conn.release();
  }
});

// GET /api/appointments/my?scope=upcoming|previous|all
exports.myList = asyncHandler(async (req, res) => {
  const today = todayStr();
  const scope = req.query.scope || 'all';
  let extra = '';
  let order = 'a.appointment_date DESC, a.appointment_time DESC';
  const params = [req.user.patientId];
  if (scope === 'upcoming') {
    extra = " AND a.status IN ('Pending','Confirmed') AND a.appointment_date >= ?";
    order = 'a.appointment_date ASC, a.appointment_time ASC';
    params.push(today);
  } else if (scope === 'previous') {
    extra = " AND (a.status IN ('Completed','Cancelled','Rejected') OR a.appointment_date < ?)";
    params.push(today);
  }
  const [rows] = await db.query(`${SELECT} WHERE a.patient_id = ?${extra} ORDER BY ${order}`, params);
  res.json({ appointments: rows });
});

// GET /api/appointments/my/stats
exports.myStats = asyncHandler(async (req, res) => {
  const [rows] = await db.query(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(status IN ('Pending','Confirmed') AND appointment_date >= ?), 0) AS upcoming,
            COALESCE(SUM(status = 'Pending'), 0) AS pending,
            COALESCE(SUM(status = 'Completed'), 0) AS completed,
            COALESCE(SUM(status IN ('Cancelled','Rejected')), 0) AS cancelled
     FROM appointments WHERE patient_id = ?`,
    [todayStr(), req.user.patientId]
  );
  const s = rows[0];
  res.json({ stats: Object.fromEntries(Object.entries(s).map(([k, val]) => [k, Number(val)])) });
});

// PATCH /api/appointments/:id/cancel
exports.cancel = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.id);
  const [rows] = await db.query('SELECT * FROM appointments WHERE id = ? AND patient_id = ?', [id, req.user.patientId]);
  if (!rows.length) throw new ApiError(404, 'Appointment not found');
  const appt = rows[0];
  if (!['Pending', 'Confirmed'].includes(appt.status)) {
    throw new ApiError(400, `A ${appt.status.toLowerCase()} appointment cannot be cancelled`);
  }
  if (appt.appointment_date < todayStr()) throw new ApiError(400, 'Past appointments cannot be cancelled');
  await db.query("UPDATE appointments SET status = 'Cancelled' WHERE id = ?", [id]);
  await notifications.appointmentEvent(id, 'Cancelled', 'patient');
  res.json({ message: 'Appointment cancelled', appointment: await fetchOne(id) });
});

// ----------------------------------------------------------------- doctor
// GET /api/appointments/doctor?scope=pending|today|upcoming|history|all
exports.doctorList = asyncHandler(async (req, res) => {
  const today = todayStr();
  const scope = req.query.scope || 'all';
  const params = [req.user.doctorId];
  let extra = '';
  let order = 'a.appointment_date ASC, a.appointment_time ASC';
  if (scope === 'pending') {
    extra = " AND a.status = 'Pending'";
  } else if (scope === 'today') {
    extra = " AND a.appointment_date = ? AND a.status IN ('Pending','Confirmed','Completed')";
    params.push(today);
  } else if (scope === 'upcoming') {
    extra = " AND a.appointment_date >= ? AND a.status IN ('Pending','Confirmed')";
    params.push(today);
  } else if (scope === 'history') {
    extra = " AND (a.status IN ('Completed','Cancelled','Rejected') OR a.appointment_date < ?)";
    order = 'a.appointment_date DESC, a.appointment_time DESC';
    params.push(today);
  } else {
    order = 'a.appointment_date DESC, a.appointment_time DESC';
  }
  // doctors only ever query their own doctor_id
  const [rows] = await db.query(`${SELECT} WHERE a.doctor_id = ?${extra} ORDER BY ${order}`, params);
  res.json({ appointments: rows });
});

// GET /api/appointments/doctor/stats
exports.doctorStats = asyncHandler(async (req, res) => {
  const today = todayStr();
  const [rows] = await db.query(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(appointment_date = ? AND status IN ('Pending','Confirmed','Completed')), 0) AS today,
            COALESCE(SUM(appointment_date >= ? AND status IN ('Pending','Confirmed')), 0) AS upcoming,
            COALESCE(SUM(status = 'Pending'), 0) AS pending,
            COALESCE(SUM(status = 'Completed'), 0) AS completed
     FROM appointments WHERE doctor_id = ?`,
    [today, today, req.user.doctorId]
  );
  res.json({ stats: Object.fromEntries(Object.entries(rows[0]).map(([k, val]) => [k, Number(val)])) });
});

// ----------------------------------------------------- doctor + admin
const DOCTOR_TRANSITIONS = {
  Pending: ['Confirmed', 'Rejected'],
  Confirmed: ['Completed'],
};
const ALL_STATUSES = ['Pending', 'Confirmed', 'Rejected', 'Cancelled', 'Completed'];

// PATCH /api/appointments/:id/status  { status, note }
exports.setStatus = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.id);
  const { status } = req.body || {};
  const note = v.clean((req.body || {}).note) || null;
  if (!ALL_STATUSES.includes(status)) throw new ApiError(400, `Status must be one of: ${ALL_STATUSES.join(', ')}`);
  if (note && note.length > 500) throw new ApiError(400, 'Note can be at most 500 characters');

  const [rows] = await db.query('SELECT * FROM appointments WHERE id = ?', [id]);
  if (!rows.length) throw new ApiError(404, 'Appointment not found');
  const appt = rows[0];

  if (req.user.role === 'doctor') {
    if (appt.doctor_id !== req.user.doctorId) throw new ApiError(403, 'This appointment is not assigned to you');
    const allowed = DOCTOR_TRANSITIONS[appt.status] || [];
    if (!allowed.includes(status)) throw new ApiError(400, `A ${appt.status.toLowerCase()} appointment cannot be changed to ${status.toLowerCase()}`);
  }

  try {
    await db.query('UPDATE appointments SET status = ?, doctor_note = COALESCE(?, doctor_note) WHERE id = ?', [status, note, id]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new ApiError(409, 'Another active appointment already holds this slot');
    throw err;
  }
  if (status !== appt.status && status !== 'Pending') await notifications.appointmentEvent(id, status, req.user.role);
  res.json({ message: `Appointment marked as ${status}`, appointment: await fetchOne(id) });
});

// GET /api/appointments/:id  - patient (own), doctor (own), admin (any)
exports.getOne = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.id);
  const appt = await fetchOne(id);
  if (!appt) throw new ApiError(404, 'Appointment not found');
  const { role, patientId, doctorId } = req.user;
  if ((role === 'patient' && appt.patient_id !== patientId) || (role === 'doctor' && appt.doctor_id !== doctorId)) {
    throw new ApiError(403, 'You cannot view this appointment');
  }
  res.json({ appointment: appt });
});

exports.SELECT = SELECT;

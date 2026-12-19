const ApiError = require('../utils/ApiError');
const { isValidTime } = require('../utils/validators');
const { todayStr, nowMinutes, dayOfWeek, toMinutes, fromMinutes, normalizeTime } = require('../utils/dates');

const ACTIVE_STATUSES = ['Pending', 'Confirmed', 'Completed']; // statuses that occupy a slot

// Builds the list of slots for one doctor on one date and marks each as
// booked / past. `db` can be the pool or a transaction connection.
// With forUpdate = true the booked rows are locked (used inside booking transaction).
async function getDoctorSlots(db, doctorId, date, { forUpdate = false } = {}) {
  const [docs] = await db.query(
    'SELECT slot_duration_minutes FROM doctors WHERE id = ? AND is_active = 1',
    [doctorId]
  );
  if (!docs.length) throw new ApiError(404, 'Doctor not found');
  const duration = docs[0].slot_duration_minutes;

  // Hospital holiday or the doctor's own leave blocks the whole day.
  const [hol] = await db.query('SELECT name FROM hospital_holidays WHERE holiday_date = ?', [date]);
  if (hol.length) return { working: false, reason: 'holiday', note: hol[0].name, slots: [] };
  const [off] = await db.query(
    'SELECT reason FROM doctor_time_off WHERE doctor_id = ? AND ? BETWEEN start_date AND end_date LIMIT 1',
    [doctorId, date]
  );
  if (off.length) return { working: false, reason: 'leave', note: off[0].reason, slots: [] };

  const [sched] = await db.query(
    'SELECT start_time, end_time FROM doctor_schedules WHERE doctor_id = ? AND day_of_week = ? AND is_active = 1',
    [doctorId, dayOfWeek(date)]
  );
  if (!sched.length) return { working: false, reason: 'not_working_day', slots: [] };

  const [booked] = await db.query(
    `SELECT appointment_time FROM appointments
     WHERE doctor_id = ? AND appointment_date = ? AND status IN (?)${forUpdate ? ' FOR UPDATE' : ''}`,
    [doctorId, date, ACTIVE_STATUSES]
  );
  const bookedSet = new Set(booked.map((b) => b.appointment_time));

  const isToday = date === todayStr();
  const nowMin = nowMinutes();
  const start = toMinutes(sched[0].start_time);
  const end = toMinutes(sched[0].end_time);

  const slots = [];
  for (let m = start; m + duration <= end; m += duration) {
    const time = fromMinutes(m);
    const isBooked = bookedSet.has(time);
    const past = isToday && m <= nowMin;
    slots.push({ time, label: time.slice(0, 5), booked: isBooked, past, available: !isBooked && !past });
  }
  return { working: true, slots };
}

// ---- weekly schedule helpers (used by admin when adding/editing doctors) ----
function validateSchedule(schedule) {
  if (!Array.isArray(schedule)) throw new ApiError(400, 'Schedule must be a list');
  const seen = new Set();
  return schedule.map((s) => {
    const day = Number(s.day_of_week);
    if (!Number.isInteger(day) || day < 0 || day > 6) throw new ApiError(400, 'Schedule day must be 0 (Sun) to 6 (Sat)');
    if (seen.has(day)) throw new ApiError(400, 'Each weekday can appear only once in the schedule');
    seen.add(day);
    if (!isValidTime(s.start_time) || !isValidTime(s.end_time)) throw new ApiError(400, 'Schedule times must look like 10:00');
    const start = normalizeTime(s.start_time);
    const end = normalizeTime(s.end_time);
    if (toMinutes(end) <= toMinutes(start)) throw new ApiError(400, 'Schedule end time must be after start time');
    return { day_of_week: day, start_time: start, end_time: end };
  });
}

async function replaceSchedule(conn, doctorId, schedule) {
  await conn.query('DELETE FROM doctor_schedules WHERE doctor_id = ?', [doctorId]);
  for (const s of schedule) {
    await conn.query(
      'INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time) VALUES (?, ?, ?, ?)',
      [doctorId, s.day_of_week, s.start_time, s.end_time]
    );
  }
}

const DEFAULT_SCHEDULE = [1, 2, 3, 4, 5].map((d) => ({ day_of_week: d, start_time: '10:00:00', end_time: '16:00:00' }));

module.exports = { getDoctorSlots, validateSchedule, replaceSchedule, DEFAULT_SCHEDULE, ACTIVE_STATUSES };

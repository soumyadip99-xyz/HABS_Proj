// Fast, batched availability maths for MANY doctors / MANY days at once.
// (slotService.getDoctorSlots stays the single source of truth for BOOKING one slot; this file is for
//  browsing: "next available", "free slots per day", "who is free on this date".)
const { todayStr, nowMinutes, dayOfWeek, toMinutes, fromMinutes } = require('../utils/dates');
const { ACTIVE_STATUSES } = require('./slotService');

const addDays = (dateStr, n) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

// Loads everything needed for [from, to] with 5 queries, no matter how many doctors are asked for.
async function load(db, doctorIds, from, to) {
  const data = { duration: new Map(), sched: new Map(), off: new Map(), holidays: new Map(), booked: new Map() };
  if (!doctorIds.length) return data;
  const [docs] = await db.query('SELECT id, slot_duration_minutes FROM doctors WHERE id IN (?) AND is_active = 1', [doctorIds]);
  docs.forEach((d) => data.duration.set(d.id, d.slot_duration_minutes));
  const [sched] = await db.query('SELECT doctor_id, day_of_week, start_time, end_time FROM doctor_schedules WHERE doctor_id IN (?) AND is_active = 1', [doctorIds]);
  sched.forEach((s) => data.sched.set(`${s.doctor_id}:${s.day_of_week}`, s));
  const [off] = await db.query('SELECT doctor_id, start_date, end_date, reason FROM doctor_time_off WHERE doctor_id IN (?) AND end_date >= ? AND start_date <= ?', [doctorIds, from, to]);
  off.forEach((o) => { if (!data.off.has(o.doctor_id)) data.off.set(o.doctor_id, []); data.off.get(o.doctor_id).push(o); });
  const [hol] = await db.query('SELECT holiday_date, name FROM hospital_holidays WHERE holiday_date BETWEEN ? AND ?', [from, to]);
  hol.forEach((h) => data.holidays.set(h.holiday_date, h.name));
  const [booked] = await db.query(
    'SELECT doctor_id, appointment_date, appointment_time FROM appointments WHERE doctor_id IN (?) AND appointment_date BETWEEN ? AND ? AND status IN (?)',
    [doctorIds, from, to, ACTIVE_STATUSES]
  );
  booked.forEach((b) => {
    const key = `${b.doctor_id}|${b.appointment_date}`;
    if (!data.booked.has(key)) data.booked.set(key, new Set());
    data.booked.get(key).add(b.appointment_time);
  });
  return data;
}

// What one doctor looks like on one date.
function day(data, doctorId, date, now) {
  const closed = (reason, note = null) => ({ date, working: false, reason, note, total: 0, free: 0, firstFree: null });
  if (!data.duration.has(doctorId)) return closed('inactive');
  if (data.holidays.has(date)) return closed('holiday', data.holidays.get(date));
  const leave = (data.off.get(doctorId) || []).find((o) => date >= o.start_date && date <= o.end_date);
  if (leave) return closed('leave', leave.reason);
  const s = data.sched.get(`${doctorId}:${dayOfWeek(date)}`);
  if (!s) return closed('not_working_day');

  const duration = data.duration.get(doctorId);
  const bookedSet = data.booked.get(`${doctorId}|${date}`) || new Set();
  const isToday = date === now.date;
  let total = 0;
  let free = 0;
  let firstFree = null;
  for (let m = toMinutes(s.start_time); m + duration <= toMinutes(s.end_time); m += duration) {
    total += 1;
    const t = fromMinutes(m);
    if (bookedSet.has(t) || (isToday && m <= now.minutes)) continue;
    free += 1;
    if (!firstFree) firstFree = t;
  }
  return { date, working: true, reason: null, note: null, total, free, firstFree };
}

const clock = () => ({ date: todayStr(), minutes: nowMinutes() });

// Map(doctorId -> { date, time } | null): the first free slot in the next `days` days.
async function nextAvailable(db, doctorIds, days = 60) {
  const from = todayStr();
  const data = await load(db, doctorIds, from, addDays(from, days));
  const now = clock();
  const result = new Map();
  doctorIds.forEach((id) => {
    let found = null;
    for (let i = 0; i <= days && !found; i += 1) {
      const r = day(data, id, addDays(from, i), now);
      if (r.free > 0) found = { date: r.date, time: r.firstFree };
    }
    result.set(id, found);
  });
  return result;
}

// Map(doctorId -> number of free slots) on one date.
async function freeOnDate(db, doctorIds, date) {
  const data = await load(db, doctorIds, date, date);
  const now = clock();
  return new Map(doctorIds.map((id) => [id, day(data, id, date, now).free]));
}

// One entry per day for the next `days` days - used by the booking page.
async function calendar(db, doctorId, days = 14) {
  const from = todayStr();
  const data = await load(db, [doctorId], from, addDays(from, days));
  const now = clock();
  return Array.from({ length: days }, (_, i) => {
    const { firstFree, ...rest } = day(data, doctorId, addDays(from, i), now);
    return rest;
  });
}

module.exports = { nextAvailable, freeOnDate, calendar, addDays };

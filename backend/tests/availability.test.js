const P = require('path').join(__dirname, '..') + require('path').sep;
const path = P;
const slot = require(path + 'services/slotService.js');
const av = require(path + 'services/availabilityService.js');
const { todayStr, nowMinutes, toMinutes, fromMinutes } = require(path + 'utils/dates.js');

let pass = 0, fail = 0;
const check = (name, ok, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + extra}`); };

const today = todayStr();
const D = (n) => av.addDays(today, n);

// ---- fake database: 1 doctor (id 1, 30-minute slots), works every day 09:00-11:00 (4 slots)
const data = {
  holidays: [{ holiday_date: D(2), name: 'Test Holiday' }],
  off: [{ doctor_id: 1, start_date: D(4), end_date: D(5), reason: 'Conference' }],
  booked: [
    { doctor_id: 1, appointment_date: D(1), appointment_time: '09:00:00' },
    { doctor_id: 1, appointment_date: D(1), appointment_time: '09:30:00' },
    ...['09:00:00', '09:30:00', '10:00:00', '10:30:00'].map((t) => ({ doctor_id: 1, appointment_date: D(3), appointment_time: t })),
  ],
};
const sched = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ doctor_id: 1, day_of_week: d, start_time: '09:00:00', end_time: '11:00:00' }));
const db = {
  async query(sql, params) {
    const s = sql.replace(/\s+/g, ' ');
    if (/FROM doctors WHERE id IN/.test(s)) return [[{ id: 1, slot_duration_minutes: 30 }]];
    if (/SELECT slot_duration_minutes FROM doctors WHERE id = \?/.test(s)) return [[{ slot_duration_minutes: 30 }]];
    if (/FROM doctor_schedules WHERE doctor_id IN/.test(s)) return [sched];
    if (/FROM doctor_schedules WHERE doctor_id = \? AND day_of_week = \?/.test(s)) return [sched.filter((x) => x.day_of_week === params[1])];
    if (/FROM doctor_time_off WHERE doctor_id IN/.test(s)) return [data.off.filter((o) => o.end_date >= params[1] && o.start_date <= params[2])];
    if (/FROM doctor_time_off WHERE doctor_id = \? AND \? BETWEEN/.test(s)) return [data.off.filter((o) => params[1] >= o.start_date && params[1] <= o.end_date)];
    if (/FROM hospital_holidays WHERE holiday_date BETWEEN/.test(s)) return [data.holidays.filter((h) => h.holiday_date >= params[0] && h.holiday_date <= params[1])];
    if (/FROM hospital_holidays WHERE holiday_date = \?/.test(s)) return [data.holidays.filter((h) => h.holiday_date === params[0])];
    if (/FROM appointments WHERE doctor_id IN/.test(s)) return [data.booked.filter((b) => b.appointment_date >= params[1] && b.appointment_date <= params[2])];
    if (/SELECT appointment_time FROM appointments/.test(s)) return [data.booked.filter((b) => b.appointment_date === params[1])];
    throw new Error('UNMOCKED QUERY: ' + s);
  },
};

(async () => {
  const cal = await av.calendar(db, 1, 8);
  check('calendar returns 8 entries', cal.length === 8);
  check('day+1: 2 of 4 slots booked -> 2 free', cal[1].working && cal[1].total === 4 && cal[1].free === 2, JSON.stringify(cal[1]));
  check('day+2: hospital holiday with its name', !cal[2].working && cal[2].reason === 'holiday' && cal[2].note === 'Test Holiday', JSON.stringify(cal[2]));
  check('day+3: fully booked -> working but 0 free', cal[3].working && cal[3].free === 0 && cal[3].total === 4, JSON.stringify(cal[3]));
  check('day+4 and day+5: doctor leave', cal[4].reason === 'leave' && cal[5].reason === 'leave' && cal[4].note === 'Conference', JSON.stringify([cal[4], cal[5]]));
  check('day+6 and day+7: normal days, all 4 free', cal[6].free === 4 && cal[7].free === 4, JSON.stringify([cal[6], cal[7]]));

  // today: depends on the real clock - compute the expectation independently
  const now = nowMinutes();
  const expectToday = [540, 570, 600, 630].filter((m) => m > now).length;
  check(`today: free slots match the clock (${expectToday} expected)`, cal[0].free === expectToday, JSON.stringify(cal[0]));

  const next = (await av.nextAvailable(db, [1])).get(1);
  const firstToday = [540, 570, 600, 630].find((m) => m > now);
  const expectNext = firstToday !== undefined ? { date: today, time: fromMinutes(firstToday) } : { date: D(1), time: '10:00:00' };
  check('nextAvailable picks the earliest free slot', next && next.date === expectNext.date && next.time === expectNext.time, JSON.stringify(next) + ' vs ' + JSON.stringify(expectNext));

  const free1 = (await av.freeOnDate(db, [1], D(1))).get(1);
  const free3 = (await av.freeOnDate(db, [1], D(3))).get(1);
  const free4 = (await av.freeOnDate(db, [1], D(4))).get(1);
  check('freeOnDate: day+1 = 2, fully-booked day = 0, leave day = 0', free1 === 2 && free3 === 0 && free4 === 0, [free1, free3, free4].join(','));

  // the booking code (getDoctorSlots) and the browsing code (availabilityService) must always agree
  let agree = true; let detail = '';
  for (let i = 0; i < 8; i++) {
    const r = await slot.getDoctorSlots(db, 1, D(i));
    const freeBooking = r.working ? r.slots.filter((x) => x.available).length : 0;
    if (freeBooking !== cal[i].free || r.working !== cal[i].working) { agree = false; detail += ` day+${i}: booking=${freeBooking}/${r.working} browse=${cal[i].free}/${cal[i].working};`; }
    if (!r.working && r.reason !== cal[i].reason) { agree = false; detail += ` day+${i} reason ${r.reason} vs ${cal[i].reason};`; }
  }
  check('booking logic and browsing logic agree on every one of 8 days', agree, detail);

  // schedule validation used by the doctor screen
  const ok = slot.validateSchedule([{ day_of_week: 1, start_time: '09:00', end_time: '17:00' }]);
  check('validateSchedule normalises HH:MM to HH:MM:SS', ok[0].start_time === '09:00:00' && ok[0].end_time === '17:00:00', JSON.stringify(ok));
  const bad = (fn) => { try { fn(); return false; } catch (e) { return e.status === 400; } };
  check('validateSchedule rejects end before start', bad(() => slot.validateSchedule([{ day_of_week: 1, start_time: '12:00', end_time: '09:00' }])));
  check('validateSchedule rejects a weekday used twice', bad(() => slot.validateSchedule([{ day_of_week: 1, start_time: '09:00', end_time: '10:00' }, { day_of_week: 1, start_time: '11:00', end_time: '12:00' }])));
  check('validateSchedule rejects day 7 and non-numbers', bad(() => slot.validateSchedule([{ day_of_week: 7, start_time: '09:00', end_time: '10:00' }])) && bad(() => slot.validateSchedule([{ day_of_week: 'x', start_time: '09:00', end_time: '10:00' }])));
  check('validateSchedule rejects non-list input', bad(() => slot.validateSchedule('nope')));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('CRASH', e); process.exit(2); });

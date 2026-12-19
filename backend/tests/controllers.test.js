const { P, fakeDb, req, call, check, done } = require('./harness.js');
const av = require(P + 'services/availabilityService.js');
const { todayStr, dayOfWeek } = require(P + 'utils/dates.js');
const today = todayStr();
const D = (n) => av.addDays(today, n);
const sql = (needle) => fakeDb.log.filter((l) => l.sql.includes(needle));

(async () => {
  // =========================================================== doctor search
  const doctors = [
    { id: 1, name: 'Dr Asha Roy', specialization: 'Cardiologist', qualification: 'MD', experience_years: 12, consultation_fee: '800.00', rating_avg: '4.5', rating_count: 10, photo_url: null, profile_photo: null, department_id: 1, department_name: 'Cardiology', slot_duration_minutes: 30, bio: '' },
    { id: 2, name: 'Dr Bimal Sen', specialization: 'Dentist', qualification: 'BDS', experience_years: 5, consultation_fee: '300.00', rating_avg: null, rating_count: 0, photo_url: null, profile_photo: null, department_id: 2, department_name: 'Dental', slot_duration_minutes: 30, bio: '' },
    { id: 3, name: 'Dr Chitra Das', specialization: 'Neurologist', qualification: 'DM', experience_years: 20, consultation_fee: '1200.00', rating_avg: '3.8', rating_count: 4, photo_url: null, profile_photo: null, department_id: 3, department_name: 'Neurology', slot_duration_minutes: 30, bio: '' },
    { id: 4, name: 'Dr Dev Paul', specialization: 'Cardiologist', qualification: 'MD', experience_years: 8, consultation_fee: '500.00', rating_avg: '4.9', rating_count: 2, photo_url: null, profile_photo: null, department_id: 1, department_name: 'Cardiology', slot_duration_minutes: 30, bio: '' },
  ];
  const sched = [0, 1, 2, 3, 4, 5, 6].flatMap((d) => [1, 2, 3].map((id) => ({ doctor_id: id, day_of_week: d, start_time: '09:00:00', end_time: '11:00:00' })));
  // doctor 3 is on leave for the next 10 days; doctor 4 is not available at all (inactive in the availability data)
  const off = [{ doctor_id: 3, start_date: D(0), end_date: D(9), reason: 'Leave' }];
  fakeDb.handler = (s, p) => {
    s = s.replace(/\s+/g, ' ');
    if (/LIMIT 300/.test(s)) return doctors.map((d) => ({ ...d }));
    if (/FROM doctors WHERE id IN/.test(s)) return p[0].filter((id) => id !== 4).map((id) => ({ id, slot_duration_minutes: 30 }));
    if (/FROM doctor_schedules WHERE doctor_id IN/.test(s)) return sched.filter((x) => p[0].includes(x.doctor_id));
    if (/FROM doctor_time_off WHERE doctor_id IN/.test(s)) return off.filter((o) => p[0].includes(o.doctor_id));
    if (/FROM hospital_holidays/.test(s)) return [];
    if (/FROM appointments WHERE doctor_id IN/.test(s)) return [];
    throw new Error('UNMOCKED: ' + s.slice(0, 90));
  };
  const dc = require(P + 'controllers/doctorController.js');
  const list = async (query) => call(dc.list, req({ query }));

  let r = await list({});
  check('search: no paging -> everyone returned (legacy mode), 4 doctors', r.status === 200 && r.body.doctors.length === 4 && r.body.pagination.total === 4 && r.body.pagination.pages === 1, JSON.stringify(r.body?.pagination || r.error?.message));
  check('search: fee is a number and rating is a number or null', typeof r.body.doctors[0].consultation_fee === 'number' && r.body.doctors.every((d) => d.rating_avg === null || typeof d.rating_avg === 'number'));
  check('search: every doctor has a next_available key (null when none)', r.body.doctors.every((d) => 'next_available' in d));
  check('search: inactive doctor 4 has next_available = null', r.body.doctors.find((d) => d.id === 4).next_available === null);
  check('search: doctor 3 (on leave 10 days) next available is after the leave', r.body.doctors.find((d) => d.id === 3).next_available?.date === D(10), JSON.stringify(r.body.doctors.find((d) => d.id === 3).next_available));
  check('search: private columns are not leaked (no profile_photo)', r.body.doctors.every((d) => !('profile_photo' in d)));

  r = await list({ page: '1', limit: '3' });
  check('search: page 1 of limit 3 -> 3 doctors, 2 pages', r.body.doctors.length === 3 && r.body.pagination.pages === 2 && r.body.pagination.total === 4);
  r = await list({ page: '2', limit: '3' });
  check('search: page 2 -> the remaining 1 doctor', r.body.doctors.length === 1);
  r = await list({ page: '3', limit: '3' });
  check('search: page beyond the end -> empty list, total still 4', r.body.doctors.length === 0 && r.body.pagination.total === 4);
  r = await list({ limit: '500' });
  check('search: limit is capped at 50', r.body.pagination.limit === 50);

  r = await list({ sort: 'fee_low', page: '1' });
  check('sort fee_low: 300, 500, 800, 1200', r.body.doctors.map((d) => d.consultation_fee).join() === '300,500,800,1200', r.body.doctors.map((d) => d.consultation_fee).join());
  r = await list({ sort: 'fee_high', page: '1' });
  check('sort fee_high: 1200, 800, 500, 300', r.body.doctors.map((d) => d.consultation_fee).join() === '1200,800,500,300');
  r = await list({ sort: 'rating', page: '1' });
  check('sort rating: 4.9, 4.5, 3.8 and the unrated doctor LAST', r.body.doctors.map((d) => d.id).join() === '4,1,3,2', r.body.doctors.map((d) => d.id).join());
  r = await list({ sort: 'experience', page: '1' });
  check('sort experience: 20, 12, 8, 5 years', r.body.doctors.map((d) => d.experience_years).join() === '20,12,8,5');
  r = await list({ sort: 'name', page: '1' });
  check('sort name: A to Z', r.body.doctors.map((d) => d.id).join() === '1,2,3,4');
  r = await list({ sort: 'soonest', page: '1' });
  const ids = r.body.doctors.map((d) => d.id);
  check('sort soonest: doctors with a slot first, leave doctor next, unavailable last', ids[ids.length - 1] === 4 && ids.indexOf(3) > ids.indexOf(1) && ids.indexOf(3) > ids.indexOf(2), ids.join());

  r = await list({ min_rating: '4', page: '1' });
  check('min_rating 4: only 4.5 and 4.9 (unrated excluded)', r.body.doctors.map((d) => d.id).sort().join() === '1,4', r.body.doctors.map((d) => d.id).join());
  r = await list({ available_on: D(3), page: '1' });
  check('available_on: leave doctor (3) and unavailable doctor (4) are excluded', r.body.doctors.map((d) => d.id).sort().join() === '1,2', r.body.doctors.map((d) => d.id).join());
  r = await list({ available_on: D(12), page: '1' });
  check('available_on after the leave: doctor 3 is back', r.body.doctors.some((d) => d.id === 3));

  fakeDb.log.length = 0;
  r = await list({ search: '50%_off!' });
  const main = sql('LIMIT 300')[0];
  check('search: % _ ! typed by the user are escaped in the LIKE parameter', main && main.params.includes('%50!%!_off!!%'), JSON.stringify(main?.params));
  check('search: LIKE uses an explicit ESCAPE clause', main && /ESCAPE '!'/.test(main.sql));
  r = await list({ search: ['a', 'b'] });
  check('search: a repeated parameter (array) is ignored, not a crash', r.status === 200, r.error?.stack);
  r = await list({ search: 'x'.repeat(101) });
  check('search: 101 characters -> 400', r.status === 400);

  fakeDb.log.length = 0;
  await list({ department_id: '2', specialization: 'Dentist', max_fee: '600', min_experience: '3' });
  const m2 = sql('LIMIT 300')[0];
  check('filters: department, speciality, fee and experience reach the SQL as bound parameters', m2 && m2.params.includes(2) && m2.params.includes('Dentist') && m2.params.includes(600) && m2.params.includes(3), JSON.stringify(m2?.params));
  check('filters: no user text is pasted into the SQL string', m2 && !/Dentist|600/.test(m2.sql));

  for (const [label, q] of [['unknown sort', { sort: 'bogus' }], ['min_rating 9', { min_rating: '9' }], ['max_fee abc', { max_fee: 'abc' }], ['max_fee negative', { max_fee: '-5' }], ['min_experience 500', { min_experience: '500' }], ['past available_on', { available_on: '2000-01-01' }], ['garbage available_on', { available_on: 'tomorrow' }], ['department_id abc', { department_id: 'abc' }]]) {
    r = await list(q);
    check(`validation: ${label} -> 400`, r.status === 400, `status ${r.status} ${r.error?.message}`);
  }

  // =========================================================== doctor schedule / leave
  const sc = require(P + 'controllers/scheduleController.js');
  // next Saturday (dow 6) and next Monday (dow 1) from today
  let sat = today; while (dayOfWeek(sat) !== 6 || sat === today) sat = av.addDays(sat, 1);
  let mon = today; while (dayOfWeek(mon) !== 1 || mon === today) mon = av.addDays(mon, 1);
  let appts = [];
  fakeDb.handler = (s, p, inConn) => {
    s = s.replace(/\s+/g, ' ');
    if (/SELECT slot_duration_minutes FROM doctors WHERE id = \?/.test(s)) return [{ slot_duration_minutes: 30 }];
    if (/FROM appointments a JOIN patients p/.test(s)) return appts;
    if (/FROM doctor_time_off WHERE doctor_id = \? AND start_date <= \?/.test(s)) return [];
    if (/^DELETE FROM doctor_schedules/.test(s) || /^INSERT INTO doctor_schedules/.test(s)) return { affectedRows: 1 };
    if (/^UPDATE appointments SET status = 'Cancelled'/.test(s)) return { affectedRows: p[0].length };
    if (/^INSERT INTO doctor_time_off/.test(s)) return { insertId: 77 };
    if (/FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN users pu/.test(s)) return [];
    if (/SELECT a.id, a.appointment_date/.test(s)) return [];
    return [];
  };
  const weekdays = [1, 2, 3, 4, 5].map((d) => ({ day_of_week: d, start_time: '09:00', end_time: '12:00' }));
  const doctorReq = (body) => req({ user: { id: 5, role: 'doctor', doctorId: 1 }, body });

  appts = [];
  r = await call(sc.updateMine, doctorReq({ schedule: weekdays }));
  check('schedule: saving with no bookings works', r.status === 200 && r.body.message, r.error?.message);
  check('schedule: runs in a transaction (BEGIN ... COMMIT) and replaces the days', sql('BEGIN').length > 0 && sql('COMMIT').length > 0 && sql('DELETE FROM doctor_schedules').length > 0 && sql('INSERT INTO doctor_schedules').length === 5);

  appts = [{ id: 11, appointment_date: sat, appointment_time: '10:00:00', status: 'Pending', patient_name: 'Rahul S' }];
  fakeDb.log.length = 0;
  r = await call(sc.updateMine, doctorReq({ schedule: weekdays }));
  check('schedule: an appointment on a day that is no longer a working day -> 409 CONFLICTS with details', r.status === 409 && r.error?.errorCode === 'CONFLICTS' && r.error.details.count === 1 && r.error.details.appointments[0].patient === 'Rahul S', JSON.stringify(r.error));
  check('schedule: on conflict NOTHING was written (no DELETE/INSERT/UPDATE, no transaction)', fakeDb.log.length > 0 && fakeDb.log.every((l) => /^SELECT/i.test(l.sql)), JSON.stringify(fakeDb.log.map((l) => l.sql.slice(0, 40))));
  r = await call(sc.updateMine, doctorReq({ schedule: weekdays, affected: 'keep' }));
  check('schedule: affected=keep saves and reports kept=1', r.status === 200 && r.body.kept === 1 && r.body.cancelled === 0, JSON.stringify(r.body || r.error?.message));
  check('schedule: affected=keep does NOT cancel anything', sql("SET status = 'Cancelled'").length === 0);
  fakeDb.log.length = 0;
  r = await call(sc.updateMine, doctorReq({ schedule: weekdays, affected: 'cancel' }));
  check('schedule: affected=cancel cancels the clashing booking', r.status === 200 && r.body.cancelled === 1 && sql("SET status = 'Cancelled'").length === 1, JSON.stringify(r.body || r.error?.message));
  r = await call(sc.updateMine, doctorReq({ schedule: weekdays, affected: 'maybe' }));
  check('schedule: affected=maybe -> 400', r.status === 400);

  appts = [{ id: 12, appointment_date: mon, appointment_time: '09:30:00', status: 'Confirmed', patient_name: 'A' }];
  r = await call(sc.updateMine, doctorReq({ schedule: weekdays }));
  check('schedule: a booking that still fits (Mon 09:30, hours 09-12) is not a clash', r.status === 200, JSON.stringify(r.error));
  appts = [{ id: 13, appointment_date: mon, appointment_time: '12:00:00', status: 'Confirmed', patient_name: 'A' }];
  r = await call(sc.updateMine, doctorReq({ schedule: weekdays }));
  check('schedule: a booking that would END after closing time (12:00-12:30) is a clash', r.status === 409, `status ${r.status}`);
  appts = [{ id: 14, appointment_date: mon, appointment_time: '10:10:00', status: 'Confirmed', patient_name: 'A' }];
  r = await call(sc.updateMine, doctorReq({ schedule: weekdays }));
  check('schedule: a booking not aligned with the 30-minute grid (10:10) is a clash (prevents overlapping bookings)', r.status === 409, `status ${r.status}`);
  r = await call(sc.updateMine, doctorReq({ schedule: [{ day_of_week: 1, start_time: '12:00', end_time: '09:00' }] }));
  check('schedule: end before start -> 400', r.status === 400);

  // ---- leave
  appts = [];
  const leave = (b) => call(sc.addOff, doctorReq(b));
  r = await leave({ start_date: D(5), end_date: D(6), reason: 'Conf' });
  check('leave: valid leave -> 201 with id', r.status === 201 && r.body.id === 77, JSON.stringify(r.error?.message));
  r = await leave({ start_date: D(-1), end_date: D(2) });
  check('leave: starting in the past -> 400', r.status === 400);
  r = await leave({ start_date: D(5), end_date: D(4) });
  check('leave: ending before it starts -> 400', r.status === 400);
  r = await leave({ start_date: D(1), end_date: D(400) });
  check('leave: longer than a year -> 400', r.status === 400);
  r = await leave({ start_date: D(1), end_date: D(1), reason: 'x'.repeat(201) });
  check('leave: reason over 200 characters -> 400', r.status === 400);
  r = await leave({ start_date: D(1), end_date: D(1), reason: 12345 });
  check('leave: non-text reason -> 400', r.status === 400);
  r = await leave({ start_date: 'abc', end_date: 'def' });
  check('leave: garbage dates -> 400', r.status === 400);
  r = await leave({});
  check('leave: empty body -> 400', r.status === 400);
  appts = [{ id: 21, appointment_date: D(5), appointment_time: '10:00:00', status: 'Pending', patient_name: 'Rahul S' }];
  r = await leave({ start_date: D(5), end_date: D(6) });
  check('leave: covering a booked day -> 409 CONFLICTS', r.status === 409 && r.error.errorCode === 'CONFLICTS');
  fakeDb.log.length = 0;
  r = await leave({ start_date: D(5), end_date: D(6), affected: 'cancel' });
  check('leave: affected=cancel -> leave saved + booking cancelled in one transaction', r.status === 201 && r.body.cancelled === 1 && sql('COMMIT').length === 1 && sql("SET status = 'Cancelled'").length === 1);
  r = await leave({ start_date: D(5), end_date: D(6), affected: 'keep' });
  check('leave: affected=keep -> saved, booking kept', r.status === 201 && r.body.kept === 1);

  // ---- holidays
  const adminReq = (body) => req({ user: { id: 1, role: 'admin' }, body });
  fakeDb.handler = (s) => {
    s = s.replace(/\s+/g, ' ');
    if (/^INSERT INTO hospital_holidays/.test(s)) return { insertId: 9 };
    if (/SELECT COUNT\(\*\) AS n FROM appointments/.test(s)) return [{ n: 3 }];
    return [];
  };
  r = await call(sc.addHoliday, adminReq({ date: D(10), name: 'Diwali' }));
  check('holiday: valid -> 201 and reports 3 existing appointments (not cancelled)', r.status === 201 && r.body.existing_appointments === 3, JSON.stringify(r.error?.message));
  r = await call(sc.addHoliday, adminReq({ date: D(-3), name: 'Old' }));
  check('holiday: past date -> 400', r.status === 400);
  r = await call(sc.addHoliday, adminReq({ date: D(10), name: 99 }));
  check('holiday: non-text name -> 400', r.status === 400);
  r = await call(sc.addHoliday, adminReq({ date: D(10), name: 'A' }));
  check('holiday: 1-letter name -> 400', r.status === 400);
  fakeDb.handler = (s) => { if (/^INSERT INTO hospital_holidays/.test(s.trim())) { const e = new Error('dup'); e.code = 'ER_DUP_ENTRY'; throw e; } return []; };
  r = await call(sc.addHoliday, adminReq({ date: D(10), name: 'Diwali' }));
  check('holiday: duplicate date -> 409 with a friendly message', r.status === 409 && /already/i.test(r.error.message));
  done();
})().catch((e) => { console.error('CRASH', e); process.exit(2); });

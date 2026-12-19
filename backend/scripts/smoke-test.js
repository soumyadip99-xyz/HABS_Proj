// End-to-end API smoke test. Run it while the backend is running and the
// database has been seeded:   npm run smoke
// Needs Node 18+ (uses the built-in fetch). It creates one test patient.
const BASE = process.env.API_URL || 'http://localhost:5000/api';
// The smoke test talks to the same database as the server so it can plant a KNOWN one-time code
// (the real code is random and only exists in the email). The verification endpoint itself is still the real one.
const db = require('../config/db');
const otpService = require('../services/otpService');
const stamp = Date.now();
const patient = { name: 'Smoke Tester', email: `smoke${stamp}@example.com`, password: 'Test@1234' };

let passed = 0;
let failed = 0;

async function call(method, path, { token, body, form } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { ...(form ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: form || (body ? JSON.stringify(body) : undefined),
  });
  let data = {};
  try { data = await res.json(); } catch { /* empty body */ }
  return { status: res.status, data };
}

function check(name, condition, extra = '') {
  if (condition) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; console.log(`  FAIL  ${name} ${extra}`); }
}

// next Monday-Friday that is at least 2 days away, formatted YYYY-MM-DD
function nextWeekday() {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  while ([0, 6].includes(d.getDay())) d.setDate(d.getDate() + 1);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function addDaysStr(str, n) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
function pastDate() {
  const d = new Date();
  d.setDate(d.getDate() - 3);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

(async () => {
  console.log(`Smoke test against ${BASE}\n`);

  console.log('Public');
  let r = await call('GET', '/health');
  check('server is up', r.status === 200);
  r = await call('GET', '/doctors');
  check('public doctor list works without login', r.status === 200 && r.data.doctors?.length > 0);
  const doctorId = r.data.doctors?.[0]?.id;
  r = await call('GET', '/doctors?search=zzzzzz');
  check('doctor search returns empty list for no match', r.status === 200 && r.data.doctors.length === 0);
  r = await call('GET', '/departments');
  check('public departments list works', r.status === 200 && r.data.departments?.length > 0);
  r = await call('POST', '/contact', { body: { name: 'A', email: 'bad', message: 'x' } });
  check('contact form rejects invalid input', r.status === 400);

  console.log('\nAuthentication');
  r = await call('POST', '/auth/register', { body: { ...patient, password: 'short' } });
  check('weak password is rejected at registration', r.status === 400);
  r = await call('POST', '/auth/register', { body: patient });
  check('registration creates an unverified account and issues NO token', r.status === 201 && r.data.needsVerification === true && !r.data.token);
  r = await call('POST', '/auth/register', { body: patient });
  check('registering again right away hits the resend cooldown', r.status === 429 && r.data.code === 'OTP_COOLDOWN');
  r = await call('POST', '/auth/login', { body: { email: patient.email, password: patient.password } });
  check('unverified patient cannot log in', r.status === 403 && r.data.code === 'EMAIL_NOT_VERIFIED');
  r = await call('POST', '/auth/login', { body: { email: patient.email, password: 'wrong-password' } });
  check('wrong password is rejected', r.status === 401);

  const [[urow]] = await db.query('SELECT id FROM users WHERE email = ?', [patient.email]);
  const plant = async (code, minutes = 5) => {
    await db.query('UPDATE email_otps SET otp_hash = ?, attempts = 0, expires_at = DATE_ADD(NOW(), INTERVAL ? MINUTE) WHERE user_id = ?',
      [otpService.hashOtp(urow.id, code), minutes, urow.id]);
  };
  const [[stored]] = await db.query('SELECT otp_hash FROM email_otps WHERE user_id = ?', [urow.id]);
  check('OTP is stored as a hash, not as plain digits', stored && /^[0-9a-f]{64}$/.test(stored.otp_hash));

  console.log('\nEmail OTP verification');
  await plant('123456');
  r = await call('POST', '/auth/verify-email', { body: { email: patient.email, otp: '000000' } });
  check('incorrect OTP is rejected', r.status === 400 && r.data.code === 'OTP_INVALID');
  await plant('123456', -1);
  r = await call('POST', '/auth/verify-email', { body: { email: patient.email, otp: '123456' } });
  check('expired OTP is rejected', r.status === 400 && r.data.code === 'OTP_EXPIRED');
  await plant('123456');
  for (let i = 0; i < 5; i += 1) await call('POST', '/auth/verify-email', { body: { email: patient.email, otp: '999999' } });
  r = await call('POST', '/auth/verify-email', { body: { email: patient.email, otp: '123456' } });
  check('too many wrong attempts locks the code (even the right code is refused)', r.status === 429 && r.data.code === 'OTP_LOCKED');
  await plant('123456');
  r = await call('POST', '/auth/verify-email', { body: { email: patient.email, otp: '123456' } });
  check('correct OTP verifies the email and logs the patient in', r.status === 200 && r.data.token && r.data.user?.role === 'patient');
  const patientToken = r.data.token;
  r = await call('POST', '/auth/verify-email', { body: { email: patient.email, otp: '123456' } });
  check('a verified email cannot be verified again', r.status === 400);
  r = await call('POST', '/auth/register', { body: patient });
  check('duplicate (verified) email is rejected', r.status === 409);
  r = await call('POST', '/auth/login', { body: { email: patient.email, password: patient.password } });
  check('patient login works after verification', r.status === 200 && r.data.user?.role === 'patient');

  r = await call('POST', '/auth/login', { body: { email: 'admin@hospital.com', password: 'Admin@123' } });
  check('admin login works', r.status === 200 && r.data.user?.role === 'admin');
  const adminToken = r.data.token;

  console.log('\nAuthorization');
  r = await call('GET', '/patients/me');
  check('protected route rejects visitor without token', r.status === 401);
  r = await call('GET', '/admin/stats', { token: patientToken });
  check('patient cannot open admin API', r.status === 403);
  r = await call('GET', '/appointments/doctor', { token: patientToken });
  check('patient cannot open doctor API', r.status === 403);

  console.log('\nAdmin');
  r = await call('GET', '/admin/stats', { token: adminToken });
  check('admin stats come from the database', r.status === 200 && typeof r.data.stats?.patients === 'number');
  const deps = (await call('GET', '/departments')).data.departments;
  const newDoctor = {
    name: `Dr. Smoke ${stamp}`, email: `drsmoke${stamp}@hospital.com`, password: 'Doctor@123',
    department_id: deps[0].id, qualification: 'MBBS', specialization: deps[0].name,
    experience_years: 5, consultation_fee: 300,
  };
  r = await call('POST', '/admin/doctors', { token: adminToken, body: newDoctor });
  check('admin can add a doctor', r.status === 201);
  const newDoctorId = r.data.id;
  r = await call('GET', `/doctors/${newDoctorId}`);
  check('new doctor appears on the public website API', r.status === 200 && r.data.doctor?.name === newDoctor.name);
  r = await call('POST', '/auth/login', { body: { email: newDoctor.email, password: newDoctor.password } });
  check('new doctor can log in', r.status === 200 && r.data.user?.role === 'doctor');
  const newDoctorToken = r.data.token;

  console.log('\nBooking');
  const date = nextWeekday();
  r = await call('GET', `/schedules/${doctorId}/slots?date=${date}`);
  const freeSlot = r.data.slots?.find((s) => s.available);
  check('slots are returned for a working day', r.status === 200 && !!freeSlot);
  const booking = { doctor_id: doctorId, appointment_date: date, appointment_time: freeSlot?.time, reason: 'Smoke test' };
  r = await call('POST', '/appointments', { token: patientToken, body: booking });
  check('patient can book an appointment', r.status === 201 && r.data.appointment?.status === 'Pending');
  const apptId = r.data.appointment?.id;
  r = await call('POST', '/appointments', { token: patientToken, body: booking });
  check('double booking is prevented', r.status === 409);
  r = await call('POST', '/appointments', { token: patientToken, body: { ...booking, appointment_date: pastDate() } });
  check('past-date booking is rejected', r.status === 400);
  r = await call('POST', '/appointments', { token: patientToken, body: { ...booking, appointment_time: '03:00:00' } });
  check('booking outside working hours is rejected', r.status === 400);
  r = await call('POST', '/appointments', { body: booking });
  check('booking without login is rejected', r.status === 401);

  console.log('\nDoctor workflow');
  r = await call('PATCH', `/appointments/${apptId}/status`, { token: newDoctorToken, body: { status: 'Confirmed' } });
  check("another doctor cannot touch this doctor's appointment", r.status === 403);
  r = await call('GET', `/appointments/${apptId}`, { token: newDoctorToken });
  check("another doctor cannot view this doctor's appointment", r.status === 403);

  // Log in as the real doctor (seed accounts use the Doctor@123 password) - found via admin list
  const docs = (await call('GET', '/admin/doctors', { token: adminToken })).data.doctors;
  let ownerToken = null;
  const owner = docs.find((d) => d.id === doctorId);
  r = await call('POST', '/auth/login', { body: { email: owner.email, password: 'Doctor@123' } });
  if (r.status === 200) {
    ownerToken = r.data.token;
    r = await call('GET', '/appointments/doctor?scope=pending', { token: ownerToken });
    check('doctor sees the pending request', r.status === 200 && r.data.appointments.some((a) => a.id === apptId));
    r = await call('PATCH', `/appointments/${apptId}/status`, { token: ownerToken, body: { status: 'Confirmed' } });
    check('doctor can accept the request', r.status === 200 && r.data.appointment.status === 'Confirmed');
    r = await call('GET', '/appointments/my?scope=upcoming', { token: patientToken });
    check('patient sees the updated status', r.data.appointments?.[0]?.status === 'Confirmed');
  } else {
    console.log('  SKIP  doctor accept/reject (doctor password is not Doctor@123 - was seed.sql changed?)');
  }

  console.log('\nCancellation');
  r = await call('PATCH', `/appointments/${apptId}/cancel`, { token: patientToken });
  check('patient can cancel the appointment', r.status === 200 && r.data.appointment.status === 'Cancelled');
  r = await call('POST', '/appointments', { token: patientToken, body: booking });
  check('cancelled slot can be booked again', r.status === 201);
  const appt2 = r.data.appointment?.id || r.data.id || null;

  console.log('\nDoctor search, filters and pagination');
  r = await call('GET', '/doctors?page=1&limit=2');
  check('doctor list is paginated', r.status === 200 && r.data.doctors.length <= 2 && r.data.pagination.page === 1 && r.data.pagination.limit === 2 && r.data.pagination.total >= r.data.doctors.length);
  r = await call('GET', '/doctors');
  const allDoctors = r.data.doctors || [];
  check('list without paging still returns everyone (older screens)', r.status === 200 && allDoctors.length === r.data.pagination.total && allDoctors.length > 0);
  r = await call('GET', '/doctors?search=%25');
  check('a "%" typed in the search box is plain text, not a wildcard', r.status === 200 && r.data.doctors.length === 0);
  r = await call('GET', `/doctors?search=${encodeURIComponent(allDoctors[0]?.name.slice(0, 4) || 'Dr')}`);
  check('partial name search finds the doctor', r.status === 200 && r.data.doctors.some((d) => d.id === allDoctors[0]?.id));
  r = await call('GET', '/doctors?search=a&search=b');
  check('a repeated search parameter does not crash the server', r.status === 200);
  r = await call('GET', '/doctors?sort=fee_low&limit=50');
  const fees = (r.data.doctors || []).map((d) => d.consultation_fee);
  check('sorting by fee (low to high) works', r.status === 200 && fees.every((f, i) => i === 0 || f >= fees[i - 1]));
  r = await call('GET', '/doctors?sort=fee_high&limit=50');
  const fees2 = (r.data.doctors || []).map((d) => d.consultation_fee);
  check('sorting by fee (high to low) works', r.status === 200 && fees2.every((f, i) => i === 0 || f <= fees2[i - 1]));
  r = await call('GET', '/doctors?sort=bogus');
  check('unknown sort option is rejected', r.status === 400);
  r = await call('GET', '/doctors?min_rating=9');
  check('invalid minimum rating is rejected', r.status === 400);
  r = await call('GET', '/doctors?max_fee=abc');
  check('invalid maximum fee is rejected', r.status === 400);
  r = await call('GET', '/doctors?available_on=2000-01-01');
  check('a past "available on" date is rejected', r.status === 400);
  r = await call('GET', '/doctors?max_fee=0&limit=50');
  check('max fee filter can exclude everyone', r.status === 200 && r.data.doctors.length === 0);
  r = await call('GET', `/doctors?available_on=${date}&limit=50`);
  check('"available on" filter returns doctors with a free slot, each with a next-available slot', r.status === 200 && r.data.doctors.length > 0 && r.data.doctors.every((d) => d.next_available));
  r = await call('GET', '/doctors?sort=soonest&limit=50');
  const keys = (r.data.doctors || []).map((d) => (d.next_available ? `${d.next_available.date} ${d.next_available.time}` : '9999'));
  check('sorting by "available soonest" works', r.status === 200 && keys.every((k, i) => i === 0 || k >= keys[i - 1]));
  r = await call('GET', '/doctors/filters');
  check('filter choices (departments, specializations, fee range) are provided', r.status === 200 && Array.isArray(r.data.departments) && r.data.departments.length > 0 && Array.isArray(r.data.specializations) && r.data.fee.max >= r.data.fee.min);
  r = await call('GET', `/doctors/${doctorId}`);
  check('doctor details include the next available slot', r.status === 200 && Boolean(r.data.doctor.next_available));
  r = await call('GET', `/schedules/${doctorId}/availability?days=14`);
  check('availability calendar returns 14 days', r.status === 200 && r.data.days.length === 14 && r.data.days.some((d) => d.working && d.free > 0));

  console.log('\nNotifications');
  r = await call('GET', '/notifications');
  check('notifications need a login', r.status === 401);
  r = await call('GET', '/notifications', { token: patientToken });
  const pTypes = (r.data.notifications || []).map((n) => n.type);
  check('patient got a "booked" notification', r.status === 200 && pTypes.includes('appointment_booked'));
  check('unread counter matches', r.data.unread >= 1);
  if (ownerToken) {
    check('patient got a "confirmed" notification when the doctor accepted', pTypes.includes('appointment_confirmed'));
    r = await call('GET', '/notifications', { token: ownerToken });
    const dTypes = (r.data.notifications || []).map((n) => n.type);
    check('doctor got a "new appointment" notification', dTypes.includes('appointment_new'));
    check('doctor got a "cancelled" notification when the patient cancelled', dTypes.includes('appointment_cancelled'));
    const doctorNotifId = r.data.notifications?.[0]?.id;
    r = await call('PATCH', `/notifications/${doctorNotifId}/read`, { token: patientToken });
    check("a patient cannot touch a doctor's notification", r.status === 404);
  }
  r = await call('GET', '/notifications', { token: patientToken });
  const firstId = r.data.notifications?.[0]?.id;
  const before = r.data.unread;
  r = await call('PATCH', `/notifications/${firstId}/read`, { token: patientToken });
  check('marking one notification as read lowers the counter', r.status === 200 && r.data.unread === before - 1);
  r = await call('PATCH', '/notifications/read-all', { token: patientToken });
  check('mark all as read sets the counter to 0', r.status === 200 && r.data.unread === 0);

  console.log('\nMedical history & prescriptions');
  r = await call('GET', '/medical/history/me', { token: patientToken });
  check('patient can read their medical history', r.status === 200);
  r = await call('PUT', '/medical/history/me', { token: patientToken, body: { allergies: 'Penicillin', chronic_conditions: 'Asthma' } });
  check('patient can save medical history', r.status === 200 && r.data.history.allergies === 'Penicillin');
  r = await call('PUT', '/medical/history/me', { token: patientToken, body: { allergies: 'Penicillin', notes: 'x'.repeat(1001) } });
  check('over-long history field is rejected', r.status === 400);
  r = await call('GET', '/medical/history/me', { token: adminToken });
  check('admin cannot use the patient history endpoint', r.status === 403);
  r = await call('GET', '/medical/prescriptions/my', { token: adminToken });
  check('admin cannot list prescriptions', r.status === 403);
  r = await call('GET', '/medical/prescriptions/my');
  check('prescriptions need a login', r.status === 401);

  if (ownerToken && appt2) {
    r = await call('GET', `/medical/appointments/${appt2}`, { token: ownerToken });
    check('doctor cannot open records of a still-pending appointment', r.status === 400);
    r = await call('PATCH', `/appointments/${appt2}/status`, { token: ownerToken, body: { status: 'Confirmed' } });
    check('doctor confirms the appointment', r.status === 200);
    r = await call('GET', `/medical/appointments/${appt2}`, { token: ownerToken });
    check('doctor sees the patient history for a confirmed visit', r.status === 200 && r.data.history?.allergies === 'Penicillin');
    r = await call('GET', `/medical/appointments/${appt2}`, { token: newDoctorToken });
    check('a different doctor cannot open the record', r.status === 404);
    r = await call('GET', `/medical/appointments/${appt2}`, { token: patientToken });
    check('a patient cannot use the doctor record endpoint', r.status === 403);
    r = await call('GET', `/medical/appointments/${appt2}`, { token: adminToken });
    check('admin cannot open the doctor record endpoint', r.status === 403);

    const good = { diagnosis: 'Viral fever', advice: 'Rest and fluids', items: [{ medicine_name: 'Paracetamol', dosage: '500 mg', frequency: 'Twice a day', duration: '3 days' }] };
    const rxUrl = `/medical/appointments/${appt2}/prescription`;
    r = await call('PUT', rxUrl, { token: ownerToken, body: { ...good, items: [] } });
    check('prescription without medicines is rejected', r.status === 400);
    r = await call('PUT', rxUrl, { token: ownerToken, body: { ...good, diagnosis: '  ' } });
    check('prescription without diagnosis is rejected', r.status === 400);
    r = await call('PUT', rxUrl, { token: ownerToken, body: { ...good, items: [{ ...good.items[0], dosage: '' }] } });
    check('medicine without dosage is rejected', r.status === 400);
    r = await call('PUT', rxUrl, { token: newDoctorToken, body: good });
    check('a different doctor cannot write the prescription', r.status === 404);
    r = await call('PUT', rxUrl, { token: patientToken, body: good });
    check('a patient cannot write a prescription', r.status === 403);
    r = await call('PUT', rxUrl, { token: ownerToken, body: good });
    check('doctor can write the prescription', r.status === 201 && r.data.prescription?.items?.length === 1);
    const rxId = r.data.prescription?.id;

    r = await call('DELETE', `/admin/appointments/${appt2}`, { token: adminToken });
    check('admin cannot delete an appointment that has a prescription', r.status === 409);

    // ---- PDF downloads ----
    const getPdf = async (path, token) => {
      const resp = await fetch(`${BASE}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      const buf = Buffer.from(await resp.arrayBuffer());
      return { status: resp.status, type: resp.headers.get('content-type') || '', head: buf.subarray(0, 4).toString(), size: buf.length };
    };
    let pdfRes = await getPdf(`/appointments/${appt2}/receipt`, patientToken);
    check('patient can download the booking confirmation PDF', pdfRes.status === 200 && pdfRes.type.includes('application/pdf') && pdfRes.head === '%PDF' && pdfRes.size > 1000);
    pdfRes = await getPdf(`/appointments/${appt2}/receipt`, ownerToken);
    check('the doctor can download it too', pdfRes.status === 200 && pdfRes.head === '%PDF');
    pdfRes = await getPdf(`/appointments/${appt2}/receipt`, newDoctorToken);
    check('a different doctor cannot download it', pdfRes.status === 404);
    pdfRes = await getPdf(`/appointments/${appt2}/receipt`);
    check('confirmation PDF needs a login', pdfRes.status === 401);
    pdfRes = await getPdf(`/appointments/${apptId}/receipt`, patientToken);
    check('no confirmation PDF for a cancelled appointment', pdfRes.status === 400);
    pdfRes = await getPdf(`/medical/prescriptions/${rxId}/pdf`, patientToken);
    check('patient can download the prescription PDF', pdfRes.status === 200 && pdfRes.type.includes('application/pdf') && pdfRes.head === '%PDF');
    pdfRes = await getPdf(`/medical/prescriptions/${rxId}/pdf`, newDoctorToken);
    check('a different doctor cannot download the prescription PDF', pdfRes.status === 404);
    pdfRes = await getPdf(`/medical/prescriptions/${rxId}/pdf`, adminToken);
    check('admin cannot download the prescription PDF', pdfRes.status === 403);

    r = await call('GET', '/medical/prescriptions/my', { token: patientToken });
    check('patient sees their prescription', r.status === 200 && (r.data.prescriptions || []).some((x) => x.id === rxId));
    r = await call('GET', `/medical/prescriptions/${rxId}`, { token: patientToken });
    check('patient can open it (and cannot edit)', r.status === 200 && r.data.prescription.editable === false);
    r = await call('GET', `/medical/prescriptions/${rxId}`, { token: newDoctorToken });
    check('a different doctor cannot open it', r.status === 404);
    r = await call('GET', `/medical/prescriptions/${rxId}`, { token: adminToken });
    check('admin cannot open it', r.status === 403);

    const other = await call('POST', '/auth/login', { body: { email: 'rahul@example.com', password: 'Patient@123' } });
    if (other.status === 200) {
      r = await call('GET', `/medical/prescriptions/${rxId}`, { token: other.data.token });
      check("another patient cannot open this patient's prescription", r.status === 404);
      r = await call('GET', '/medical/prescriptions/my', { token: other.data.token });
      check("another patient's list does not contain it", r.status === 200 && !(r.data.prescriptions || []).some((x) => x.id === rxId));
    } else {
      console.log('  SKIP  second-patient privacy checks (demo patient rahul@example.com could not log in)');
    }

    r = await call('GET', '/notifications?limit=30', { token: patientToken });
    check('patient was notified about the new prescription', (r.data.notifications || []).some((n) => n.type === 'prescription_new'));

    r = await call('PUT', rxUrl, { token: ownerToken, body: { ...good, advice: 'Rest, fluids and a follow-up if fever stays' } });
    check('doctor can edit within the allowed time', r.status === 200 && r.data.prescription.advice.includes('follow-up'));
    await db.query('UPDATE prescriptions SET created_at = DATE_SUB(NOW(), INTERVAL 25 HOUR) WHERE id = ?', [rxId]);
    r = await call('PUT', rxUrl, { token: ownerToken, body: good });
    check('prescription is locked after the edit window', r.status === 403);

    console.log('\nDoctor reviews');
    const rv = `/reviews/appointments/${appt2}`;
    r = await call('PUT', rv, { token: patientToken, body: { rating: 5 } });
    check('cannot review before the visit is completed', r.status === 400);
    r = await call('PATCH', `/appointments/${appt2}/status`, { token: ownerToken, body: { status: 'Completed' } });
    check('doctor marks the visit completed', r.status === 200);
    for (const bad of [0, 6, 'abc', 2.5, null]) {
      r = await call('PUT', rv, { token: patientToken, body: { rating: bad } });
      check(`invalid rating ${JSON.stringify(bad)} is rejected`, r.status === 400);
    }
    r = await call('PUT', rv, { token: patientToken, body: { rating: 5, comment: 'x'.repeat(1001) } });
    check('over-long review comment is rejected', r.status === 400);
    r = await call('PUT', rv, { token: ownerToken, body: { rating: 5 } });
    check('a doctor cannot write a review', r.status === 403);
    if (other.status === 200) {
      r = await call('PUT', rv, { token: other.data.token, body: { rating: 1, comment: 'not my visit' } });
      check("another patient cannot review someone else's visit", r.status === 404);
    }
    r = await call('GET', `/reviews/doctor/${doctorId}`);
    const countBefore = r.data.summary?.count ?? 0;
    r = await call('PUT', rv, { token: patientToken, body: { rating: 5, comment: 'Great doctor' } });
    check('patient can review a completed visit', r.status === 201);
    r = await call('PUT', rv, { token: patientToken, body: { rating: 4, comment: 'Great doctor, long wait' } });
    check('editing the review updates it (no duplicate)', r.status === 200);
    r = await call('GET', `/reviews/doctor/${doctorId}`);
    check('public reviews need no login and count the review once', r.status === 200 && r.data.summary.count === countBefore + 1 && r.data.summary.average >= 1);
    check('public reviews show only a short patient name', r.data.reviews.length > 0 && !r.data.reviews.some((x) => /@/.test(x.patient)) && r.data.reviews.every((x) => x.patient.length < 40));
    r = await call('GET', `/doctors/${doctorId}`);
    check('doctor profile shows the rating', r.status === 200 && Number(r.data.doctor.rating_count) >= 1);
    r = await call('GET', '/notifications?limit=30', { token: ownerToken });
    check('doctor was notified about the review', (r.data.notifications || []).some((n) => n.type === 'review_new'));

    r = await call('GET', '/reviews/admin');
    check('review moderation needs a login', r.status === 401);
    r = await call('GET', '/reviews/admin', { token: patientToken });
    check('patients cannot use review moderation', r.status === 403);
    r = await call('GET', '/reviews/admin?status=all', { token: adminToken });
    const mine = (r.data.reviews || []).find((x) => x.comment === 'Great doctor, long wait');
    check('admin can list reviews', r.status === 200 && Boolean(mine));
    r = await call('PATCH', `/reviews/admin/${mine?.id}/visibility`, { token: adminToken, body: { hidden: 'yes' } });
    check('moderation rejects a non-boolean value', r.status === 400);
    r = await call('PATCH', `/reviews/admin/${mine?.id}/visibility`, { token: adminToken, body: { hidden: true } });
    check('admin can hide a review', r.status === 200);
    r = await call('GET', `/reviews/doctor/${doctorId}`);
    check('hidden review disappears from the public list', r.data.summary.count === countBefore);
    r = await call('PATCH', `/reviews/admin/${mine?.id}/visibility`, { token: adminToken, body: { hidden: false } });
    r = await call('GET', `/reviews/doctor/${doctorId}`);
    check('un-hidden review is public again', r.data.summary.count === countBefore + 1);
    r = await call('DELETE', rv, { token: patientToken });
    check('patient can delete their own review', r.status === 200);
    r = await call('GET', `/reviews/doctor/${doctorId}`);
    check('deleted review is gone', r.data.summary.count === countBefore);

    console.log('\nDoctor schedule, leave and holidays');
    r = await call('GET', '/schedules/me', { token: patientToken });
    check('patients cannot use the doctor schedule screen', r.status === 403);
    r = await call('GET', '/schedules/me', { token: ownerToken });
    check('doctor can read their own schedule', r.status === 200 && Array.isArray(r.data.schedule) && r.data.schedule.length > 0);
    const orig = r.data.schedule.map((x) => ({ day_of_week: x.day_of_week, start_time: String(x.start_time).slice(0, 5), end_time: String(x.end_time).slice(0, 5) }));
    r = await call('PUT', '/schedules/me', { token: ownerToken, body: { schedule: [{ day_of_week: 1, start_time: '12:00', end_time: '09:00' }] } });
    check('a schedule that ends before it starts is rejected', r.status === 400);
    r = await call('PUT', '/schedules/me', { token: ownerToken, body: { schedule: [orig[0], orig[0]] } });
    check('the same weekday twice is rejected', r.status === 400);
    r = await call('PUT', '/schedules/me', { token: patientToken, body: { schedule: orig } });
    check('a patient cannot change a doctor schedule', r.status === 403);
    r = await call('PUT', '/schedules/me', { token: ownerToken, body: { schedule: orig } });
    check('doctor can save their (unchanged) schedule', r.status === 200);

    // an extra pending booking on `date`, so that schedule changes and leave have something to clash with
    r = await call('GET', `/schedules/${doctorId}/slots?date=${date}`);
    const extraSlot = (r.data.slots || []).find((x) => x.available && x.time !== freeSlot?.time);
    let extraId = null;
    if (extraSlot) {
      r = await call('POST', '/appointments', { token: patientToken, body: { ...booking, appointment_time: extraSlot.time, reason: 'Schedule test' } });
      extraId = r.data.appointment?.id || null;
      check('an extra booking is created for the clash tests', r.status === 201 && Boolean(extraId));
    } else {
      console.log('  SKIP  clash tests (no second free slot on the test date)');
    }

    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    const without = orig.filter((x) => x.day_of_week !== weekday);
    if (extraId) {
      r = await call('PUT', '/schedules/me', { token: ownerToken, body: { schedule: without } });
      check('removing a working day that has bookings asks for a decision (409)', r.status === 409 && r.data.code === 'CONFLICTS' && r.data.details?.count >= 1);
      r = await call('PUT', '/schedules/me', { token: ownerToken, body: { schedule: without, affected: 'maybe' } });
      check('an unknown "affected" choice is rejected', r.status === 400);
      r = await call('PUT', '/schedules/me', { token: ownerToken, body: { schedule: without, affected: 'keep' } });
      check('with "keep", the schedule changes and the booking stays', r.status === 200 && r.data.kept >= 1);
      r = await call('GET', `/schedules/${doctorId}/slots?date=${date}`);
      check('that weekday now shows as not working', r.data.working === false && r.data.reason === 'not_working_day');
      r = await call('PUT', '/schedules/me', { token: ownerToken, body: { schedule: orig } });
      check('the original schedule is restored', r.status === 200);
    }

    // ---- leave
    const leaveBody = { start_date: date, end_date: date, reason: 'Smoke leave' };
    r = await call('POST', '/schedules/me/time-off', { token: patientToken, body: leaveBody });
    check('a patient cannot add doctor leave', r.status === 403);
    r = await call('POST', '/schedules/me/time-off', { token: ownerToken, body: { start_date: pastDate(), end_date: date } });
    check('leave starting in the past is rejected', r.status === 400);
    r = await call('POST', '/schedules/me/time-off', { token: ownerToken, body: { start_date: date, end_date: addDaysStr(date, -1) } });
    check('leave ending before it starts is rejected', r.status === 400);
    r = await call('POST', '/schedules/me/time-off', { token: ownerToken, body: { start_date: date, end_date: addDaysStr(date, 400) } });
    check('leave longer than a year is rejected', r.status === 400);
    if (extraId) {
      r = await call('POST', '/schedules/me/time-off', { token: ownerToken, body: leaveBody });
      check('leave on a day with bookings asks for a decision (409)', r.status === 409 && r.data.code === 'CONFLICTS');
      r = await call('POST', '/schedules/me/time-off', { token: ownerToken, body: { ...leaveBody, affected: 'cancel' } });
      check('with "cancel", leave is added and the booking is cancelled', r.status === 201 && r.data.cancelled >= 1);
      r = await call('GET', `/appointments/${extraId}`, { token: patientToken });
      check('the affected appointment is now cancelled', r.status === 200 && r.data.appointment.status === 'Cancelled');
      r = await call('GET', '/notifications?limit=30', { token: patientToken });
      check('the patient was notified about the cancellation', (r.data.notifications || []).some((n) => n.type === 'appointment_cancelled'));
    } else {
      r = await call('POST', '/schedules/me/time-off', { token: ownerToken, body: leaveBody });
      check('leave can be added on a day without bookings', r.status === 201);
    }
    const leaveId = (await call('GET', '/schedules/me/time-off', { token: ownerToken })).data.timeOff?.find((x) => String(x.start_date).slice(0, 10) === date)?.id;
    check('leave appears in the doctor leave list', Boolean(leaveId));
    r = await call('POST', '/schedules/me/time-off', { token: ownerToken, body: leaveBody });
    check('overlapping leave is rejected', r.status === 409);
    r = await call('GET', `/schedules/${doctorId}/slots?date=${date}`);
    check('slots show the doctor is on leave', r.data.working === false && r.data.reason === 'leave');
    r = await call('POST', '/appointments', { token: patientToken, body: booking });
    check('booking on a leave day is refused by the server', r.status === 400);
    r = await call('GET', `/schedules/${doctorId}/availability?days=14`);
    check('the availability calendar marks the leave day', (r.data.days || []).some((d) => d.date === date && d.reason === 'leave'));
    r = await call('GET', `/doctors?available_on=${date}&limit=50`);
    check('the doctor on leave is not offered for that date', !(r.data.doctors || []).some((d) => d.id === doctorId));
    r = await call('DELETE', `/schedules/me/time-off/${leaveId}`, { token: newDoctorToken });
    check("another doctor cannot remove this doctor's leave", r.status === 404);
    r = await call('DELETE', `/schedules/me/time-off/${leaveId}`, { token: ownerToken });
    check('doctor can remove their leave', r.status === 200);
    r = await call('GET', `/schedules/${doctorId}/slots?date=${date}`);
    check('normal slots are back after the leave is removed', r.data.working === true);
    r = await call('DELETE', `/schedules/me/time-off/${leaveId}`, { token: ownerToken });
    check('removing the same leave twice gives not-found', r.status === 404);

    // ---- hospital holidays (admin)
    const hday = addDaysStr(date, 7);
    r = await call('POST', '/schedules/holidays', { token: patientToken, body: { date: hday, name: 'Smoke Holiday' } });
    check('a patient cannot add a holiday', r.status === 403);
    r = await call('POST', '/schedules/holidays', { token: adminToken, body: { date: pastDate(), name: 'Old' } });
    check('a holiday in the past is rejected', r.status === 400);
    r = await call('POST', '/schedules/holidays', { token: adminToken, body: { date: hday, name: 12345 } });
    check('a non-text holiday name is rejected', r.status === 400);
    r = await call('POST', '/schedules/holidays', { token: adminToken, body: { date: hday, name: 'Smoke Holiday' } });
    check('admin can add a hospital holiday', r.status === 201);
    const holidayId = r.data.id;
    r = await call('POST', '/schedules/holidays', { token: adminToken, body: { date: hday, name: 'Again' } });
    check('two holidays on the same date are rejected', r.status === 409);
    r = await call('GET', '/schedules/holidays');
    check('holidays are public', r.status === 200 && (r.data.holidays || []).some((h) => h.id === holidayId));
    r = await call('GET', `/schedules/${doctorId}/slots?date=${hday}`);
    check('slots show the hospital is closed', r.data.working === false && r.data.reason === 'holiday');
    r = await call('POST', '/appointments', { token: patientToken, body: { ...booking, appointment_date: hday } });
    check('booking on a holiday is refused by the server', r.status === 400);
    r = await call('DELETE', `/schedules/holidays/${holidayId}`, { token: adminToken });
    check('admin can remove the holiday', r.status === 200);
    r = await call('GET', `/schedules/${doctorId}/slots?date=${hday}`);
    check('normal slots are back after the holiday is removed', r.data.working === true);
  } else {
    console.log('  SKIP  doctor prescription checks (owner doctor token or second appointment not available)');
  }

  console.log('\nProfile photo');
  // 1x1 transparent PNG
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const mkForm = (buf, type, name) => { const f = new FormData(); f.append('photo', new Blob([buf], { type }), name); return f; };
  r = await call('PUT', '/profile/photo', { form: mkForm(PNG, 'image/png', 'a.png') });
  check('photo upload without login is rejected', r.status === 401);
  r = await call('PUT', '/profile/photo', { token: patientToken, form: mkForm(Buffer.from('this is not an image at all'), 'image/png', 'fake.png') });
  check('a text file disguised as PNG is rejected (magic-byte check)', r.status === 400);
  r = await call('PUT', '/profile/photo', { token: patientToken, form: mkForm(Buffer.from('<svg/>'), 'image/svg+xml', 'a.svg') });
  check('unsupported type (SVG) is rejected', r.status === 400);
  r = await call('PUT', '/profile/photo', { token: patientToken, form: mkForm(Buffer.alloc(3 * 1024 * 1024, 1), 'image/png', 'big.png') });
  check('oversized image is rejected', r.status === 413);
  r = await call('PUT', '/profile/photo', { token: patientToken, form: mkForm(PNG, 'image/png', 'a.png') });
  check('valid PNG is uploaded', r.status === 200 && r.data.photo_url);
  r = await call('GET', '/patients/me', { token: patientToken });
  check('uploaded photo appears on the patient profile', r.status === 200 && Boolean(r.data.patient.photo_url));
  r = await call('DELETE', '/profile/photo', { token: patientToken });
  check('photo can be removed', r.status === 200 && r.data.photo_url === null);
  r = await call('PUT', '/profile/photo', { token: adminToken, form: mkForm(PNG, 'image/png', 'a.png') });
  check('admin accounts cannot use the photo endpoint', r.status === 403);

  console.log('\nSession / logout');
  r = await call('POST', '/auth/logout', { token: patientToken });
  check('logout succeeds', r.status === 200);
  r = await call('GET', '/auth/me', { token: patientToken });
  check('token is rejected on the server after logout', r.status === 401);

  console.log(`\nResult: ${passed} passed, ${failed} failed`);
  await db.end();
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error('Smoke test crashed. Is the backend running and the database seeded?', err.message);
  process.exit(1);
});

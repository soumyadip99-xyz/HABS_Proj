const bcrypt = require('bcryptjs');
const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validators');
const { todayStr } = require('../utils/dates');
const { SELECT: APPT_SELECT } = require('./appointmentController');
const { validateSchedule, replaceSchedule, DEFAULT_SCHEDULE } = require('../services/slotService');
const { photoUrl } = require('../utils/photoUrl');

// GET /api/admin/stats
exports.stats = asyncHandler(async (req, res) => {
  const [[c]] = await db.query(
    `SELECT
       (SELECT COUNT(*) FROM patients p JOIN users u ON u.id = p.user_id) AS patients,
       (SELECT COUNT(*) FROM doctors WHERE is_active = 1) AS doctors,
       (SELECT COUNT(*) FROM departments WHERE is_active = 1) AS departments,
       (SELECT COUNT(*) FROM appointments) AS appointments,
       (SELECT COUNT(*) FROM appointments WHERE status = 'Pending') AS pending,
       (SELECT COUNT(*) FROM appointments WHERE appointment_date = ?) AS today`,
    [todayStr()]
  );
  const [recent] = await db.query(`${APPT_SELECT} ORDER BY a.created_at DESC, a.id DESC LIMIT 5`);
  res.json({ stats: Object.fromEntries(Object.entries(c).map(([k, val]) => [k, Number(val)])), recent });
});

// ------------------------------------------------------------- doctors
const DOCTOR_LIST_SQL = `
  SELECT d.id, d.user_id, u.name, u.email, u.phone, d.department_id, dep.name AS department_name,
         d.qualification, d.specialization, d.experience_years, d.consultation_fee,
         d.slot_duration_minutes, d.bio, d.photo_url, u.profile_photo AS uploaded_photo, d.is_active
  FROM doctors d JOIN users u ON u.id = d.user_id JOIN departments dep ON dep.id = d.department_id`;

// GET /api/admin/doctors   (includes inactive doctors and their schedule)
exports.listDoctors = asyncHandler(async (req, res) => {
  const [doctors] = await db.query(`${DOCTOR_LIST_SQL} ORDER BY u.name`);
  const [sched] = await db.query(
    'SELECT doctor_id, day_of_week, start_time, end_time FROM doctor_schedules WHERE is_active = 1 ORDER BY day_of_week'
  );
  const byDoctor = {};
  sched.forEach((s) => {
    (byDoctor[s.doctor_id] = byDoctor[s.doctor_id] || []).push({
      day_of_week: s.day_of_week, start_time: s.start_time, end_time: s.end_time,
    });
  });
  res.json({
    doctors: doctors.map(({ uploaded_photo, ...d }) => ({
      ...d, display_photo_url: photoUrl(uploaded_photo) || d.photo_url || null, schedule: byDoctor[d.id] || [],
    })),
  });
});

// Shared validation for create + update
const readDoctorBody = (b, { isCreate }) => {
  v.requireFields(b, ['name', 'email', 'department_id', 'qualification', 'specialization']);
  if (isCreate) v.requireFields(b, ['password']);
  const name = v.clean(b.name);
  const email = v.clean(b.email).toLowerCase();
  const phone = v.clean(b.phone) || null;
  v.validateName(name);
  v.validateEmail(email);
  v.validatePhone(phone);
  if (b.password) v.validatePassword(b.password);
  const exp = Number(b.experience_years ?? 0);
  const fee = Number(b.consultation_fee ?? 0);
  const slot = Number(b.slot_duration_minutes ?? 30);
  if (!Number.isInteger(exp) || exp < 0 || exp > 70) throw new ApiError(400, 'Experience must be between 0 and 70 years');
  if (Number.isNaN(fee) || fee < 0) throw new ApiError(400, 'Consultation fee must be zero or more');
  if (![10, 15, 20, 30, 45, 60].includes(slot)) throw new ApiError(400, 'Slot duration must be 10, 15, 20, 30, 45 or 60 minutes');
  const bio = v.clean(b.bio) || null;
  if (bio && bio.length > 1000) throw new ApiError(400, 'Bio can be at most 1000 characters');
  const photo = v.clean(b.photo_url) || null;
  if (photo && !/^https?:\/\//i.test(photo)) throw new ApiError(400, 'Photo URL must start with http:// or https://');
  return {
    name, email, phone, password: b.password, department_id: v.toId(b.department_id, 'department'),
    qualification: v.clean(b.qualification), specialization: v.clean(b.specialization),
    experience_years: exp, consultation_fee: fee, slot_duration_minutes: slot, bio, photo_url: photo,
  };
};

// POST /api/admin/doctors
exports.createDoctor = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const d = readDoctorBody(b, { isCreate: true });
  const schedule = b.schedule !== undefined ? validateSchedule(b.schedule) : DEFAULT_SCHEDULE;

  const [dep] = await db.query('SELECT id FROM departments WHERE id = ?', [d.department_id]);
  if (!dep.length) throw new ApiError(400, 'Selected department does not exist');
  const [dup] = await db.query('SELECT id FROM users WHERE email = ?', [d.email]);
  if (dup.length) throw new ApiError(409, 'An account with this email already exists');

  const hash = await bcrypt.hash(d.password, 10);
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [u] = await conn.query(
      'INSERT INTO users (name, email, password_hash, role, phone, is_email_verified) VALUES (?, ?, ?, ?, ?, 1)',
      [d.name, d.email, hash, 'doctor', d.phone]
    );
    const [doc] = await conn.query(
      `INSERT INTO doctors (user_id, department_id, qualification, specialization, experience_years,
                            consultation_fee, slot_duration_minutes, bio, photo_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [u.insertId, d.department_id, d.qualification, d.specialization, d.experience_years,
        d.consultation_fee, d.slot_duration_minutes, d.bio, d.photo_url]
    );
    await replaceSchedule(conn, doc.insertId, schedule);
    await conn.commit();
    res.status(201).json({ message: 'Doctor added successfully', id: doc.insertId });
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') throw new ApiError(409, 'An account with this email already exists');
    throw err;
  } finally {
    conn.release();
  }
});

// PUT /api/admin/doctors/:id   (also used to re-activate with is_active = true)
exports.updateDoctor = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.id);
  const b = req.body || {};
  const d = readDoctorBody(b, { isCreate: false });
  const schedule = b.schedule !== undefined ? validateSchedule(b.schedule) : null;

  const [rows] = await db.query('SELECT user_id FROM doctors WHERE id = ?', [id]);
  if (!rows.length) throw new ApiError(404, 'Doctor not found');
  const userId = rows[0].user_id;

  const [dup] = await db.query('SELECT id FROM users WHERE email = ? AND id <> ?', [d.email, userId]);
  if (dup.length) throw new ApiError(409, 'Another account already uses this email');
  const [dep] = await db.query('SELECT id FROM departments WHERE id = ?', [d.department_id]);
  if (!dep.length) throw new ApiError(400, 'Selected department does not exist');

  const active = b.is_active === undefined ? null : b.is_active ? 1 : 0;
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('UPDATE users SET name = ?, email = ?, phone = ? WHERE id = ?', [d.name, d.email, d.phone, userId]);
    if (d.password) {
      await conn.query('UPDATE users SET password_hash = ? WHERE id = ?', [await bcrypt.hash(d.password, 10), userId]);
    }
    if (active !== null) {
      await conn.query('UPDATE users SET is_active = ? WHERE id = ?', [active, userId]);
      await conn.query('UPDATE doctors SET is_active = ? WHERE id = ?', [active, id]);
    }
    await conn.query(
      `UPDATE doctors SET department_id = ?, qualification = ?, specialization = ?, experience_years = ?,
              consultation_fee = ?, slot_duration_minutes = ?, bio = ?, photo_url = ? WHERE id = ?`,
      [d.department_id, d.qualification, d.specialization, d.experience_years, d.consultation_fee,
        d.slot_duration_minutes, d.bio, d.photo_url, id]
    );
    if (schedule) await replaceSchedule(conn, id, schedule);
    await conn.commit();
    res.json({ message: 'Doctor updated successfully' });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
});

// DELETE /api/admin/doctors/:id  -> deactivates (soft delete) so appointment history is kept
exports.deactivateDoctor = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.id);
  const [rows] = await db.query('SELECT user_id FROM doctors WHERE id = ?', [id]);
  if (!rows.length) throw new ApiError(404, 'Doctor not found');
  await db.query('UPDATE doctors SET is_active = 0 WHERE id = ?', [id]);
  await db.query('UPDATE users SET is_active = 0 WHERE id = ?', [rows[0].user_id]);
  res.json({ message: 'Doctor deactivated. Their appointment history is kept' });
});

// ------------------------------------------------------------ patients
// GET /api/admin/patients
exports.listPatients = asyncHandler(async (req, res) => {
  const [rows] = await db.query(
    `SELECT p.id, u.name, u.email, u.phone, p.gender, p.date_of_birth, p.blood_group, u.is_active, u.created_at,
            (SELECT COUNT(*) FROM appointments a WHERE a.patient_id = p.id) AS appointment_count
     FROM patients p JOIN users u ON u.id = p.user_id ORDER BY u.created_at DESC`
  );
  res.json({ patients: rows });
});

// -------------------------------------------------------- appointments
// GET /api/admin/appointments?search=&status=&doctor_id=&date=
exports.listAppointments = asyncHandler(async (req, res) => {
  const where = [];
  const params = [];
  const search = v.clean(req.query.search);
  if (search) {
    where.push('(pu.name LIKE ? OR du.name LIKE ? OR a.id = ?)');
    params.push(`%${search}%`, `%${search}%`, Number(search) || 0);
  }
  if (req.query.status) {
    where.push('a.status = ?');
    params.push(req.query.status);
  }
  if (req.query.doctor_id) {
    where.push('a.doctor_id = ?');
    params.push(v.toId(req.query.doctor_id, 'doctor id'));
  }
  if (req.query.date) {
    if (!v.isValidDate(req.query.date)) throw new ApiError(400, 'Invalid date filter');
    where.push('a.appointment_date = ?');
    params.push(req.query.date);
  }
  const sql = `${APPT_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
               ORDER BY a.appointment_date DESC, a.appointment_time DESC LIMIT 500`;
  const [rows] = await db.query(sql, params);
  res.json({ appointments: rows });
});

// DELETE /api/admin/appointments/:id
exports.deleteAppointment = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.id);
  // Prescriptions are medical records (and are linked with "cascade delete"), so an appointment that has one is never deleted.
  const [rx] = await db.query('SELECT id FROM prescriptions WHERE appointment_id = ?', [id]);
  if (rx.length) throw new ApiError(409, 'This appointment has a prescription attached, so it cannot be deleted. Medical records are kept.');
  const [r] = await db.query('DELETE FROM appointments WHERE id = ?', [id]);
  if (!r.affectedRows) throw new ApiError(404, 'Appointment not found');
  res.json({ message: 'Appointment record deleted' });
});

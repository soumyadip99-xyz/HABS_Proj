const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validators');
const { attachPhoto } = require('../utils/photoUrl');

const PROFILE_SQL = `
  SELECT p.id, u.name, u.email, u.phone, u.profile_photo, p.date_of_birth, p.gender, p.blood_group, p.address
  FROM patients p JOIN users u ON u.id = p.user_id WHERE p.id = ?`;

// GET /api/patients/me  (patient) - a patient can only ever see their own profile
exports.getMe = asyncHandler(async (req, res) => {
  const [rows] = await db.query(PROFILE_SQL, [req.user.patientId]);
  if (!rows.length) throw new ApiError(404, 'Patient profile not found');
  res.json({ patient: attachPhoto(rows[0]) });
});

// PUT /api/patients/me
exports.updateMe = asyncHandler(async (req, res) => {
  const b = req.body || {};
  v.requireFields(b, ['name']);
  const name = v.clean(b.name);
  const phone = v.clean(b.phone) || null;
  v.validateName(name);
  v.validatePhone(phone);
  if (b.date_of_birth && !v.isValidDate(b.date_of_birth)) throw new ApiError(400, 'Invalid date of birth');
  if (b.date_of_birth && b.date_of_birth > new Date().toISOString().slice(0, 10)) {
    throw new ApiError(400, 'Date of birth cannot be in the future');
  }
  const gender = ['Male', 'Female', 'Other'].includes(b.gender) ? b.gender : null;
  const blood = v.clean(b.blood_group) || null;
  if (blood && !/^(A|B|AB|O)[+-]$/.test(blood)) throw new ApiError(400, 'Blood group must look like A+, O-, AB+');
  const address = v.clean(b.address) || null;
  if (address && address.length > 255) throw new ApiError(400, 'Address is too long');

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('UPDATE users SET name = ?, phone = ? WHERE id = ?', [name, phone, req.user.id]);
    await conn.query(
      'UPDATE patients SET date_of_birth = ?, gender = ?, blood_group = ?, address = ? WHERE id = ?',
      [b.date_of_birth || null, gender, blood, address, req.user.patientId]
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
  const [rows] = await db.query(PROFILE_SQL, [req.user.patientId]);
  res.json({ message: 'Profile updated', patient: attachPhoto(rows[0]) });
});

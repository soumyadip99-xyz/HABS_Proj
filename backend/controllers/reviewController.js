const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validators');
const notifications = require('../services/notificationService');

const comment = (value) => {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) return null;
  if (typeof value !== 'string') throw new ApiError(400, 'Comment must be text');
  const t = value.trim();
  if (t.length > 1000) throw new ApiError(400, 'Comment can be at most 1000 characters');
  return t;
};

// "Rahul Sharma" -> "Rahul S." so public reviews do not expose full names
const maskName = (name) => {
  const parts = String(name).trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
};

// The patient's own COMPLETED appointment - the only thing that can be reviewed.
const ownCompleted = async (appointmentId, patientId) => {
  const [rows] = await db.query('SELECT id, doctor_id, status FROM appointments WHERE id = ? AND patient_id = ?', [appointmentId, patientId]);
  if (!rows.length) throw new ApiError(404, 'Appointment not found');
  if (rows[0].status !== 'Completed') throw new ApiError(400, 'You can review a doctor only after your visit is completed');
  return rows[0];
};

// ---------------------------------------------------------------- patient
// GET /api/reviews/appointments/:id  -> the patient's own review of that visit (or null)
exports.getMine = asyncHandler(async (req, res) => {
  const appt = await ownCompleted(v.toId(req.params.id), req.user.patientId);
  const [rows] = await db.query('SELECT id, rating, comment, is_hidden FROM reviews WHERE appointment_id = ?', [appt.id]);
  res.json({ review: rows[0] || null });
});

// PUT /api/reviews/appointments/:id  { rating: 1-5, comment? }  -> create or edit own review
exports.save = asyncHandler(async (req, res) => {
  const appt = await ownCompleted(v.toId(req.params.id), req.user.patientId);
  const b = req.body || {};
  const rating = Number(b.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new ApiError(400, 'Please choose a rating from 1 to 5 stars');
  const text = comment(b.comment);

  const [existing] = await db.query('SELECT id FROM reviews WHERE appointment_id = ?', [appt.id]);
  let reviewId;
  if (existing.length) {
    reviewId = existing[0].id;
    // editing never un-hides a review the admin has hidden
    await db.query('UPDATE reviews SET rating = ?, comment = ? WHERE id = ?', [rating, text, reviewId]);
  } else {
    const [r] = await db.query(
      'INSERT INTO reviews (appointment_id, patient_id, doctor_id, rating, comment) VALUES (?, ?, ?, ?, ?)',
      [appt.id, req.user.patientId, appt.doctor_id, rating, text]
    );
    reviewId = r.insertId;
    await notifications.reviewEvent(reviewId);
  }
  res.status(existing.length ? 200 : 201).json({ message: existing.length ? 'Review updated' : 'Thank you for your review', review: { id: reviewId, rating, comment: text } });
});

// DELETE /api/reviews/appointments/:id  -> remove own review
exports.removeMine = asyncHandler(async (req, res) => {
  const appt = await ownCompleted(v.toId(req.params.id), req.user.patientId);
  await db.query('DELETE FROM reviews WHERE appointment_id = ? AND patient_id = ?', [appt.id, req.user.patientId]);
  res.json({ message: 'Review removed' });
});

// ---------------------------------------------------------------- public
// GET /api/reviews/doctor/:doctorId?page=1&limit=10   (no login - shown on the public doctor page)
exports.forDoctor = asyncHandler(async (req, res) => {
  const doctorId = v.toId(req.params.doctorId);
  const [doc] = await db.query('SELECT id FROM doctors WHERE id = ? AND is_active = 1', [doctorId]);
  if (!doc.length) throw new ApiError(404, 'Doctor not found');
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 30);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);

  const [[sum]] = await db.query('SELECT COUNT(*) AS n, AVG(rating) AS avg FROM reviews WHERE doctor_id = ? AND is_hidden = 0', [doctorId]);
  const [dist] = await db.query('SELECT rating, COUNT(*) AS n FROM reviews WHERE doctor_id = ? AND is_hidden = 0 GROUP BY rating', [doctorId]);
  const [rows] = await db.query(
    `SELECT r.rating, r.comment, UNIX_TIMESTAMP(r.created_at) AS ts, u.name AS patient_name
     FROM reviews r JOIN patients p ON p.id = r.patient_id JOIN users u ON u.id = p.user_id
     WHERE r.doctor_id = ? AND r.is_hidden = 0 ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?`,
    [doctorId, limit, (page - 1) * limit]
  );
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  dist.forEach((d) => { distribution[d.rating] = Number(d.n); });
  const count = Number(sum.n);
  res.json({
    summary: { count, average: count ? Math.round(Number(sum.avg) * 10) / 10 : null, distribution },
    reviews: rows.map((r) => ({ rating: r.rating, comment: r.comment, ts: Number(r.ts), patient: maskName(r.patient_name) })),
    hasMore: page * limit < count,
  });
});

// ---------------------------------------------------------------- admin moderation
// GET /api/reviews/admin?status=all|visible|hidden
exports.adminList = asyncHandler(async (req, res) => {
  const where = { visible: 'WHERE r.is_hidden = 0', hidden: 'WHERE r.is_hidden = 1' }[req.query.status] || '';
  const [rows] = await db.query(
    `SELECT r.id, r.rating, r.comment, r.is_hidden, UNIX_TIMESTAMP(r.created_at) AS ts,
            a.appointment_date, du.name AS doctor_name, pu.name AS patient_name
     FROM reviews r JOIN appointments a ON a.id = r.appointment_id
     JOIN doctors d ON d.id = r.doctor_id JOIN users du ON du.id = d.user_id
     JOIN patients p ON p.id = r.patient_id JOIN users pu ON pu.id = p.user_id
     ${where} ORDER BY r.created_at DESC, r.id DESC LIMIT 200`
  );
  res.json({ reviews: rows });
});

// PATCH /api/reviews/admin/:id/visibility  { hidden: true | false }
exports.adminSetVisibility = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.id);
  const hidden = req.body && req.body.hidden;
  if (typeof hidden !== 'boolean') throw new ApiError(400, '"hidden" must be true or false');
  const [rows] = await db.query('SELECT id FROM reviews WHERE id = ?', [id]);
  if (!rows.length) throw new ApiError(404, 'Review not found');
  await db.query('UPDATE reviews SET is_hidden = ? WHERE id = ?', [hidden ? 1 : 0, id]);
  res.json({ message: hidden ? 'Review hidden from the public' : 'Review is visible again' });
});

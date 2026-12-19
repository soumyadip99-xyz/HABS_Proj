const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validators');
const pdf = require('../services/pdfService');

// GET /api/appointments/:id/receipt   -> PDF appointment confirmation
// Allowed: the patient who booked it, the doctor it is with, or an admin. Everyone else gets "not found".
exports.receipt = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.id);
  const [rows] = await db.query(
    `SELECT a.id, a.patient_id, a.doctor_id, a.appointment_date, a.appointment_time, a.status, a.reason,
            pu.name AS patient_name, pu.phone AS patient_phone, pu.email AS patient_email, p.gender, p.date_of_birth,
            du.name AS doctor_name, d.specialization, d.qualification, d.consultation_fee, dep.name AS department_name
     FROM appointments a
     JOIN patients p ON p.id = a.patient_id JOIN users pu ON pu.id = p.user_id
     JOIN doctors d ON d.id = a.doctor_id JOIN users du ON du.id = d.user_id
     JOIN departments dep ON dep.id = d.department_id
     WHERE a.id = ?`,
    [id]
  );
  const a = rows[0];
  const allowed = a && (req.user.role === 'admin'
    || (req.user.role === 'patient' && a.patient_id === req.user.patientId)
    || (req.user.role === 'doctor' && a.doctor_id === req.user.doctorId));
  if (!allowed) throw new ApiError(404, 'Appointment not found');
  if (['Cancelled', 'Rejected'].includes(a.status)) {
    throw new ApiError(400, `No confirmation is available for a ${a.status.toLowerCase()} appointment`);
  }
  const buffer = await pdf.receipt(a);
  pdf.sendPdf(res, `appointment-APT-${pdf.pad(a.id)}.pdf`, buffer);
});

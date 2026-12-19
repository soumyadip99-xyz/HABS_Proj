const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validators');
const notifications = require('../services/notificationService');
const pdf = require('../services/pdfService');

const EDIT_HOURS = Number(process.env.PRESCRIPTION_EDIT_HOURS) || 24;
const MAX_ITEMS = 15;

// ---- small validation helper: returns trimmed text or null, throws a friendly 400 otherwise ----
const text = (value, label, { max, min = 0, required = false }) => {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    if (required) throw new ApiError(400, `${label} is required`);
    return null;
  }
  if (typeof value !== 'string') throw new ApiError(400, `${label} must be text`);
  const t = value.trim();
  if (t.length < min) throw new ApiError(400, `${label} must be at least ${min} characters`);
  if (t.length > max) throw new ApiError(400, `${label} can be at most ${max} characters`);
  return t;
};

// =====================================================================  medical history (patient)
const HISTORY_FIELDS = [
  ['allergies', 'Allergies'],
  ['chronic_conditions', 'Long-term conditions'],
  ['past_surgeries', 'Past surgeries'],
  ['current_medications', 'Current medicines'],
  ['notes', 'Other notes'],
];

const loadHistory = async (patientId) => {
  const [rows] = await db.query(
    'SELECT allergies, chronic_conditions, past_surgeries, current_medications, notes, updated_at FROM medical_history WHERE patient_id = ?',
    [patientId]
  );
  return rows[0] || null;
};

// GET /api/medical/history/me
exports.getMyHistory = asyncHandler(async (req, res) => {
  const history = (await loadHistory(req.user.patientId))
    || { allergies: null, chronic_conditions: null, past_surgeries: null, current_medications: null, notes: null, updated_at: null };
  res.json({ history });
});

// PUT /api/medical/history/me
exports.putMyHistory = asyncHandler(async (req, res) => {
  const b = req.body || {};
  const vals = HISTORY_FIELDS.map(([key, label]) => text(b[key], label, { max: 1000 }));
  await db.query(
    `INSERT INTO medical_history (patient_id, allergies, chronic_conditions, past_surgeries, current_medications, notes)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE allergies = ?, chronic_conditions = ?, past_surgeries = ?, current_medications = ?, notes = ?`,
    [req.user.patientId, ...vals, ...vals]
  );
  res.json({ message: 'Medical history saved', history: await loadHistory(req.user.patientId) });
});

// =====================================================================  prescriptions
const RX_SELECT = `
  SELECT rx.id, rx.appointment_id, rx.patient_id, rx.doctor_id, rx.diagnosis, rx.advice, rx.follow_up_date,
         UNIX_TIMESTAMP(rx.created_at) AS created_ts, UNIX_TIMESTAMP(rx.updated_at) AS updated_ts,
         (rx.created_at > DATE_SUB(NOW(), INTERVAL ${EDIT_HOURS} HOUR)) AS editable,
         a.appointment_date, a.appointment_time,
         du.name AS doctor_name, d.qualification, d.specialization, dep.name AS department_name,
         pu.name AS patient_name, p.gender AS patient_gender, p.date_of_birth AS patient_dob, p.blood_group AS patient_blood_group
  FROM prescriptions rx
  JOIN appointments a ON a.id = rx.appointment_id
  JOIN doctors d ON d.id = rx.doctor_id JOIN users du ON du.id = d.user_id JOIN departments dep ON dep.id = d.department_id
  JOIN patients p ON p.id = rx.patient_id JOIN users pu ON pu.id = p.user_id`;

const attachItems = async (rxRows, { forDoctor }) => {
  if (!rxRows.length) return rxRows;
  const [items] = await db.query(
    'SELECT prescription_id, medicine_name, dosage, frequency, duration, instructions FROM prescription_items WHERE prescription_id IN (?) ORDER BY sort_order, id',
    [rxRows.map((r) => r.id)]
  );
  return rxRows.map((r) => ({
    ...r,
    editable: forDoctor ? Boolean(r.editable) : false,
    items: items.filter((i) => i.prescription_id === r.id).map(({ prescription_id, ...rest }) => rest),
  }));
};

const loadPrescription = async (id, { forDoctor }) => {
  const [rows] = await db.query(`${RX_SELECT} WHERE rx.id = ?`, [id]);
  return (await attachItems(rows, { forDoctor }))[0];
};

// GET /api/medical/prescriptions/my   (patient) - only their own
exports.myPrescriptions = asyncHandler(async (req, res) => {
  const [rows] = await db.query(`${RX_SELECT} WHERE rx.patient_id = ? ORDER BY rx.created_at DESC, rx.id DESC LIMIT 100`, [req.user.patientId]);
  res.json({ prescriptions: await attachItems(rows, { forDoctor: false }) });
});

// GET /api/medical/prescriptions/:id   (the patient it belongs to, or the doctor who wrote it)
// Anyone else gets "not found" - the response never reveals that the record exists.
exports.getPrescription = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.id);
  const rx = await loadPrescription(id, { forDoctor: req.user.role === 'doctor' });
  const owner = rx && (req.user.role === 'patient' ? rx.patient_id === req.user.patientId : rx.doctor_id === req.user.doctorId);
  if (!owner) throw new ApiError(404, 'Prescription not found');
  res.json({ prescription: rx });
});

// GET /api/medical/prescriptions/:id/pdf   (same access rule as viewing it)
exports.prescriptionPdf = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.id);
  const rx = await loadPrescription(id, { forDoctor: req.user.role === 'doctor' });
  const owner = rx && (req.user.role === 'patient' ? rx.patient_id === req.user.patientId : rx.doctor_id === req.user.doctorId);
  if (!owner) throw new ApiError(404, 'Prescription not found');
  pdf.sendPdf(res, `prescription-RX-${pdf.pad(rx.id)}.pdf`, await pdf.prescription(rx));
});

// A doctor may open records only for THEIR OWN appointments that are Confirmed or Completed.
const doctorAppointment = async (appointmentId, doctorId, conn = db) => {
  const [rows] = await conn.query(
    `SELECT a.id, a.patient_id, a.appointment_date, a.appointment_time, a.status, a.reason,
            pu.name AS patient_name, p.gender, p.date_of_birth, p.blood_group
     FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN users pu ON pu.id = p.user_id
     WHERE a.id = ? AND a.doctor_id = ?`,
    [appointmentId, doctorId]
  );
  if (!rows.length) throw new ApiError(404, 'Appointment not found');
  if (!['Confirmed', 'Completed'].includes(rows[0].status)) {
    throw new ApiError(400, 'Medical records are available only for confirmed or completed appointments');
  }
  return rows[0];
};

// GET /api/medical/appointments/:id   (doctor) - patient's history + this visit's prescription
exports.doctorRecord = asyncHandler(async (req, res) => {
  const appt = await doctorAppointment(v.toId(req.params.id), req.user.doctorId);
  const history = await loadHistory(appt.patient_id);
  const [rx] = await db.query('SELECT id FROM prescriptions WHERE appointment_id = ?', [appt.id]);
  const prescription = rx.length ? await loadPrescription(rx[0].id, { forDoctor: true }) : null;
  res.json({ appointment: appt, history, prescription, editHours: EDIT_HOURS });
});

const readPrescriptionBody = (b, appointmentDate) => {
  const diagnosis = text(b.diagnosis, 'Diagnosis', { min: 3, max: 500, required: true });
  const advice = text(b.advice, 'Advice', { max: 1000 });
  let followUp = null;
  if (b.follow_up_date) {
    if (!v.isValidDate(b.follow_up_date)) throw new ApiError(400, 'Follow-up date is not a valid date');
    if (b.follow_up_date < String(appointmentDate).slice(0, 10)) throw new ApiError(400, 'Follow-up date cannot be before the visit date');
    followUp = b.follow_up_date;
  }
  if (!Array.isArray(b.items) || b.items.length === 0) throw new ApiError(400, 'Add at least one medicine');
  if (b.items.length > MAX_ITEMS) throw new ApiError(400, `A prescription can have at most ${MAX_ITEMS} medicines`);
  const items = b.items.map((it, i) => {
    if (!it || typeof it !== 'object') throw new ApiError(400, `Medicine ${i + 1} is invalid`);
    const n = `Medicine ${i + 1}`;
    return [
      text(it.medicine_name, `${n}: name`, { min: 2, max: 120, required: true }),
      text(it.dosage, `${n}: dosage`, { max: 60, required: true }),
      text(it.frequency, `${n}: how often`, { max: 60, required: true }),
      text(it.duration, `${n}: duration`, { max: 60, required: true }),
      text(it.instructions, `${n}: instructions`, { max: 200 }),
      i,
    ];
  });
  return { diagnosis, advice, followUp, items };
};

// PUT /api/medical/appointments/:id/prescription   (doctor) - create, or edit within the allowed time
exports.savePrescription = asyncHandler(async (req, res) => {
  const appointmentId = v.toId(req.params.id);
  const conn = await db.getConnection();
  let rxId;
  let isUpdate = false;
  try {
    await conn.beginTransaction();
    const appt = await doctorAppointment(appointmentId, req.user.doctorId, conn);
    const data = readPrescriptionBody(req.body || {}, appt.appointment_date);

    const [existing] = await conn.query(
      `SELECT id, (created_at > DATE_SUB(NOW(), INTERVAL ${EDIT_HOURS} HOUR)) AS editable FROM prescriptions WHERE appointment_id = ? FOR UPDATE`,
      [appointmentId]
    );
    if (existing.length) {
      if (!existing[0].editable) {
        throw new ApiError(403, `This prescription is locked. It can only be edited within ${EDIT_HOURS} hours of being written`);
      }
      rxId = existing[0].id;
      isUpdate = true;
      await conn.query('UPDATE prescriptions SET diagnosis = ?, advice = ?, follow_up_date = ? WHERE id = ?', [data.diagnosis, data.advice, data.followUp, rxId]);
      await conn.query('DELETE FROM prescription_items WHERE prescription_id = ?', [rxId]);
    } else {
      const [r] = await conn.query(
        'INSERT INTO prescriptions (appointment_id, patient_id, doctor_id, diagnosis, advice, follow_up_date) VALUES (?, ?, ?, ?, ?, ?)',
        [appointmentId, appt.patient_id, req.user.doctorId, data.diagnosis, data.advice, data.followUp]
      );
      rxId = r.insertId;
    }
    await conn.query(
      'INSERT INTO prescription_items (medicine_name, dosage, frequency, duration, instructions, sort_order, prescription_id) VALUES ?',
      [data.items.map((row) => [...row, rxId])]
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
  await notifications.prescriptionEvent(rxId, isUpdate);
  res.status(isUpdate ? 200 : 201).json({
    message: isUpdate ? 'Prescription updated' : 'Prescription saved and shared with the patient',
    prescription: await loadPrescription(rxId, { forDoctor: true }),
  });
});

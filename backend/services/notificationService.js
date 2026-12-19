const db = require('../config/db');

let realtime = null; // set by server.js (avoids a circular require)
const setRealtime = (r) => { realtime = r; };

const fmtDate = (d) => {
  const [y, m, day] = String(d).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
};
const fmtTime = (t) => {
  const [h, m] = String(t).split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

// Saves a notification and pushes it live to the user if they are online.
// A notification problem must NEVER break the action that caused it, so errors are only logged.
async function create(userId, { type, title, message, appointmentId = null }) {
  try {
    const [r] = await db.query(
      'INSERT INTO notifications (user_id, type, title, message, appointment_id) VALUES (?, ?, ?, ?, ?)',
      [userId, type, title.slice(0, 120), message.slice(0, 500), appointmentId]
    );
    const [rows] = await db.query(
      'SELECT id, type, title, message, appointment_id, is_read, UNIX_TIMESTAMP(created_at) AS ts FROM notifications WHERE id = ?',
      [r.insertId]
    );
    if (realtime) realtime.emitToUser(userId, 'notification', rows[0]);
    return rows[0];
  } catch (err) {
    console.error('[notify] could not create notification:', err.message);
    return null;
  }
}

async function loadAppointment(id) {
  const [rows] = await db.query(
    `SELECT a.id, a.appointment_date, a.appointment_time, a.doctor_note,
            p.user_id AS patient_user, d.user_id AS doctor_user, pu.name AS patient_name, du.name AS doctor_name
     FROM appointments a
     JOIN patients p ON p.id = a.patient_id JOIN users pu ON pu.id = p.user_id
     JOIN doctors d ON d.id = a.doctor_id JOIN users du ON du.id = d.user_id
     WHERE a.id = ?`,
    [id]
  );
  return rows[0];
}

const when = (a) => `${fmtDate(a.appointment_date)} at ${fmtTime(a.appointment_time)}`;

// event: 'booked' | 'Confirmed' | 'Rejected' | 'Completed' | 'Cancelled'
// actorRole: who did it ('patient' | 'doctor' | 'admin')
async function appointmentEvent(appointmentId, event, actorRole) {
  try {
    const a = await loadAppointment(appointmentId);
    if (!a) return;
    const base = { appointmentId: a.id };
    const note = a.doctor_note ? ` Note: ${a.doctor_note}` : '';
    if (event === 'booked') {
      await create(a.doctor_user, { ...base, type: 'appointment_new', title: 'New appointment request', message: `${a.patient_name} requested an appointment on ${when(a)}.` });
      await create(a.patient_user, { ...base, type: 'appointment_booked', title: 'Appointment requested', message: `Your request with ${a.doctor_name} on ${when(a)} is waiting for confirmation.` });
    } else if (event === 'Confirmed') {
      await create(a.patient_user, { ...base, type: 'appointment_confirmed', title: 'Appointment confirmed', message: `${a.doctor_name} confirmed your appointment on ${when(a)}.${note}` });
    } else if (event === 'Rejected') {
      await create(a.patient_user, { ...base, type: 'appointment_rejected', title: 'Appointment rejected', message: `${a.doctor_name} could not accept your request for ${when(a)}.${note}` });
    } else if (event === 'Completed') {
      await create(a.patient_user, { ...base, type: 'appointment_completed', title: 'Visit completed', message: `Your appointment with ${a.doctor_name} on ${when(a)} is marked as completed.` });
    } else if (event === 'Cancelled') {
      if (actorRole !== 'patient') {
        await create(a.patient_user, { ...base, type: 'appointment_cancelled', title: 'Appointment cancelled', message: `Your appointment with ${a.doctor_name} on ${when(a)} was cancelled by the hospital.` });
      }
      if (actorRole !== 'doctor') {
        await create(a.doctor_user, { ...base, type: 'appointment_cancelled', title: 'Appointment cancelled', message: `The appointment with ${a.patient_name} on ${when(a)} was cancelled.` });
      }
    }
  } catch (err) {
    console.error('[notify] appointmentEvent failed:', err.message);
  }
}

async function prescriptionEvent(prescriptionId, isUpdate) {
  try {
    const [rows] = await db.query(
      `SELECT rx.appointment_id, a.appointment_date, a.appointment_time, p.user_id AS patient_user, du.name AS doctor_name
       FROM prescriptions rx JOIN appointments a ON a.id = rx.appointment_id
       JOIN patients p ON p.id = rx.patient_id JOIN doctors d ON d.id = rx.doctor_id JOIN users du ON du.id = d.user_id
       WHERE rx.id = ?`,
      [prescriptionId]
    );
    if (!rows.length) return;
    const r = rows[0];
    await create(r.patient_user, {
      appointmentId: r.appointment_id,
      type: isUpdate ? 'prescription_updated' : 'prescription_new',
      title: isUpdate ? 'Prescription updated' : 'New prescription',
      message: `${r.doctor_name} ${isUpdate ? 'updated' : 'added'} your prescription for the visit on ${fmtDate(r.appointment_date)}.`,
    });
  } catch (err) {
    console.error('[notify] prescriptionEvent failed:', err.message);
  }
}

async function reviewEvent(reviewId) {
  try {
    const [rows] = await db.query(
      'SELECT r.appointment_id, r.rating, d.user_id AS doctor_user FROM reviews r JOIN doctors d ON d.id = r.doctor_id WHERE r.id = ?',
      [reviewId]
    );
    if (!rows.length) return;
    await create(rows[0].doctor_user, {
      appointmentId: rows[0].appointment_id, type: 'review_new', title: 'New patient review',
      message: `A patient rated you ${rows[0].rating} out of 5.`,
    });
  } catch (err) {
    console.error('[notify] reviewEvent failed:', err.message);
  }
}

module.exports = { create, appointmentEvent, prescriptionEvent, reviewEvent, setRealtime, fmtDate, fmtTime };

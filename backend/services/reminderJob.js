// Sends an in-app reminder to the patient and the doctor shortly before a CONFIRMED appointment.
// Runs inside the API process every few minutes; each appointment is reminded only once.
const db = require('../config/db');
const { create, fmtDate, fmtTime } = require('./notificationService');

const HOURS = Number(process.env.REMINDER_HOURS_BEFORE) || 24;
const EVERY_MIN = Number(process.env.REMINDER_INTERVAL_MINUTES) || 5;
let running = false;

async function runOnce() {
  if (running) return 0;
  running = true;
  let sent = 0;
  try {
    const [due] = await db.query(
      `SELECT a.id, a.appointment_date, a.appointment_time,
              p.user_id AS patient_user, d.user_id AS doctor_user, pu.name AS patient_name, du.name AS doctor_name
       FROM appointments a
       JOIN patients p ON p.id = a.patient_id JOIN users pu ON pu.id = p.user_id
       JOIN doctors d ON d.id = a.doctor_id JOIN users du ON du.id = d.user_id
       WHERE a.status = 'Confirmed' AND a.reminder_sent_at IS NULL
         AND TIMESTAMP(a.appointment_date, a.appointment_time) > NOW()
         AND TIMESTAMP(a.appointment_date, a.appointment_time) <= DATE_ADD(NOW(), INTERVAL ? HOUR)`,
      [HOURS]
    );
    for (const a of due) {
      // Claim the appointment first; if another run already did, skip it (no duplicate reminders).
      const [claim] = await db.query('UPDATE appointments SET reminder_sent_at = NOW() WHERE id = ? AND reminder_sent_at IS NULL', [a.id]);
      if (!claim.affectedRows) continue;
      const when = `${fmtDate(a.appointment_date)} at ${fmtTime(a.appointment_time)}`;
      await create(a.patient_user, { appointmentId: a.id, type: 'appointment_reminder', title: 'Appointment reminder', message: `Reminder: you have an appointment with ${a.doctor_name} on ${when}.` });
      await create(a.doctor_user, { appointmentId: a.id, type: 'appointment_reminder', title: 'Appointment reminder', message: `Reminder: appointment with ${a.patient_name} on ${when}.` });
      sent += 1;
    }
    // housekeeping: old read notifications are not needed forever
    await db.query('DELETE FROM notifications WHERE is_read = 1 AND created_at < DATE_SUB(NOW(), INTERVAL 90 DAY)');
  } catch (err) {
    console.error('[reminders] run failed:', err.message);
  } finally {
    running = false;
  }
  return sent;
}

function start() {
  if (process.env.REMINDERS_ENABLED === 'false') { console.log('Appointment reminders are disabled'); return; }
  setTimeout(runOnce, 15 * 1000);
  setInterval(runOnce, EVERY_MIN * 60 * 1000);
  console.log(`Appointment reminders on: ${HOURS}h before, checked every ${EVERY_MIN} min`);
}

module.exports = { start, runOnce };

import Modal from './Modal.jsx';
import { formatDate, formatTime } from '../utils/format.js';

// Shown when a schedule change or leave would clash with existing bookings.
// The doctor decides: keep them booked, or cancel them (patients are notified). Nothing happens before they choose.
export default function ConflictModal({ details, what, busy, onChoose, onClose }) {
  if (!details) return null;
  const rest = details.count - details.appointments.length;
  return (
    <Modal show title="Some appointments would be affected" onClose={busy ? undefined : onClose}
      footer={(
        <>
          <button className="btn btn-light me-auto" onClick={onClose} disabled={busy}>Go back</button>
          <button className="btn btn-outline-primary" onClick={() => onChoose('keep')} disabled={busy}>Keep these appointments</button>
          <button className="btn btn-danger" onClick={() => onChoose('cancel')} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2"></span>}Cancel them and notify patients
          </button>
        </>
      )}>
      <p><strong>{details.count}</strong> existing appointment{details.count === 1 ? '' : 's'} {details.count === 1 ? 'falls' : 'fall'} outside your new {what}:</p>
      <ul className="list-unstyled small">
        {details.appointments.map((a) => (
          <li key={a.id} className="mb-1"><i className="bi bi-calendar-event me-2"></i>{formatDate(a.date)}, {formatTime(a.time)} - {a.patient} <span className="text-muted">({a.status})</span></li>
        ))}
        {rest > 0 && <li className="text-muted">...and {rest} more</li>}
      </ul>
      <p className="small text-muted mb-0">
        <strong>Keep</strong>: they stay booked and you must look after them yourself.{' '}
        <strong>Cancel</strong>: they are cancelled and each patient gets a notification. Nothing has been changed yet.
      </p>
    </Modal>
  );
}

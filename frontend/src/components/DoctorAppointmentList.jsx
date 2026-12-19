import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../services/api.js';
import StatusBadge from './StatusBadge.jsx';
import ConfirmModal from './ConfirmModal.jsx';
import Modal from './Modal.jsx';
import Loader from './Loader.jsx';
import { ageFrom, formatDate, formatTime } from '../utils/format.js';

const ACTIONS = {
  Confirmed: { title: 'Accept this appointment?', button: 'Accept', variant: 'success', done: 'accepted' },
  Rejected: { title: 'Reject this appointment?', button: 'Reject', variant: 'danger', done: 'rejected' },
  Completed: { title: 'Mark as completed?', button: 'Mark completed', variant: 'primary', done: 'marked as completed' },
};

// Lists the logged-in doctor's appointments for one scope and lets them act on each.
export default function DoctorAppointmentList({ scope, title, onChanged, refreshKey = 0, emptyText = 'No appointments here.' }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [action, setAction] = useState(null); // { appt, status }
  const [note, setNote] = useState('');
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setList(null);
    api.get('/appointments/doctor', { params: { scope } })
      .then(({ data }) => setList(data.appointments))
      .catch((e) => { setError(errMsg(e)); setList([]); });
  }, [scope]);

  useEffect(() => { load(); }, [load, refreshKey]);

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      await api.patch(`/appointments/${action.appt.id}/status`, { status: action.status, note });
      setMessage(`Appointment #${action.appt.id} ${ACTIONS[action.status].done}.`);
      setAction(null);
      setNote('');
      load();
      onChanged?.();
    } catch (err) {
      setError(errMsg(err));
      setAction(null);
    } finally {
      setBusy(false);
    }
  };

  const ask = (appt, status) => { setAction({ appt, status }); setNote(''); setMessage(''); };

  return (
    <div className="panel">
      {title && <h5 className="mb-3">{title}</h5>}
      {message && <div className="alert alert-success py-2">{message}</div>}
      {error && <div className="alert alert-danger py-2">{error}</div>}
      {!list && <Loader />}
      {list && list.length === 0 && <div className="text-center text-muted py-4">{emptyText}</div>}
      {list && list.length > 0 && (
        <div className="table-responsive">
          <table className="table align-middle">
            <thead><tr><th>#</th><th>Patient</th><th>Date</th><th>Time</th><th>Reason</th><th>Status</th><th className="text-end">Actions</th></tr></thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.id}>
                  <td>{a.id}</td>
                  <td><div className="fw-semibold">{a.patient_name}</div><div className="small text-muted">{a.patient_phone || a.patient_email}</div></td>
                  <td>{formatDate(a.appointment_date)}</td>
                  <td>{formatTime(a.appointment_time)}</td>
                  <td className="small" style={{ maxWidth: 220 }}>{a.reason || <span className="text-muted">-</span>}</td>
                  <td><StatusBadge status={a.status} /></td>
                  <td className="text-end text-nowrap">
                    <button className="btn btn-light btn-sm me-1" onClick={() => setDetail(a)}>Details</button>
                    {a.status === 'Pending' && (
                      <>
                        <button className="btn btn-success btn-sm me-1" onClick={() => ask(a, 'Confirmed')}>Accept</button>
                        <button className="btn btn-outline-danger btn-sm" onClick={() => ask(a, 'Rejected')}>Reject</button>
                      </>
                    )}
                    {['Confirmed', 'Completed'].includes(a.status) && (
                      <Link to={`/doctor/appointments/${a.id}/prescription`} className="btn btn-outline-primary btn-sm me-1">
                        <i className="bi bi-file-earmark-medical me-1"></i>{a.has_prescription ? 'Prescription' : 'Write prescription'}
                      </Link>
                    )}
                    {a.status === 'Confirmed' && <button className="btn btn-primary btn-sm" onClick={() => ask(a, 'Completed')}>Mark completed</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmModal show={Boolean(action)} title={action ? ACTIONS[action.status].title : ''} confirmText={action ? ACTIONS[action.status].button : ''}
        variant={action ? ACTIONS[action.status].variant : 'primary'} busy={busy} onConfirm={run} onCancel={() => setAction(null)}>
        {action && (
          <>
            <p>{action.appt.patient_name} - {formatDate(action.appt.appointment_date)} at {formatTime(action.appt.appointment_time)}</p>
            <label className="form-label" htmlFor="doc-note">Note for the patient (optional)</label>
            <textarea id="doc-note" className="form-control" rows="2" maxLength="500" value={note} onChange={(e) => setNote(e.target.value)} />
          </>
        )}
      </ConfirmModal>

      <Modal show={Boolean(detail)} title={`Appointment #${detail?.id}`} onClose={() => setDetail(null)}
        footer={<button className="btn btn-light" onClick={() => setDetail(null)}>Close</button>}>
        {detail && (
          <div className="row g-3">
            <div className="col-6"><div className="text-muted small">Patient</div><div className="fw-semibold">{detail.patient_name}</div></div>
            <div className="col-6"><div className="text-muted small">Status</div><StatusBadge status={detail.status} /></div>
            <div className="col-6"><div className="text-muted small">Phone</div>{detail.patient_phone || '-'}</div>
            <div className="col-6"><div className="text-muted small">Email</div>{detail.patient_email}</div>
            <div className="col-4"><div className="text-muted small">Age</div>{ageFrom(detail.patient_dob) ?? '-'}</div>
            <div className="col-4"><div className="text-muted small">Gender</div>{detail.patient_gender || '-'}</div>
            <div className="col-4"><div className="text-muted small">Blood group</div>{detail.patient_blood_group || '-'}</div>
            <div className="col-6"><div className="text-muted small">Date</div>{formatDate(detail.appointment_date)}</div>
            <div className="col-6"><div className="text-muted small">Time</div>{formatTime(detail.appointment_time)}</div>
            <div className="col-12"><div className="text-muted small">Reason for visit</div>{detail.reason || '-'}</div>
            {detail.doctor_note && <div className="col-12"><div className="text-muted small">Your note</div>{detail.doctor_note}</div>}
          </div>
        )}
      </Modal>
    </div>
  );
}

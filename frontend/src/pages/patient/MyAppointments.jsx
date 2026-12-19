import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../../services/api.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import ReviewModal from '../../components/ReviewModal.jsx';
import StarRating from '../../components/StarRating.jsx';
import { downloadFile } from '../../utils/download.js';
import Loader from '../../components/Loader.jsx';
import { formatDate, formatTime, isPastDate } from '../../utils/format.js';

export default function MyAppointments() {
  const [scope, setScope] = useState('upcoming');
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [toCancel, setToCancel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toReview, setToReview] = useState(null);

  const receipt = async (a) => {
    setError('');
    try { await downloadFile(`/appointments/${a.id}/receipt`, `appointment-${a.id}.pdf`); } catch (err) { setError(errMsg(err)); }
  };

  const load = useCallback(() => {
    setList(null);
    api.get('/appointments/my', { params: { scope } })
      .then(({ data }) => setList(data.appointments))
      .catch((e) => { setError(errMsg(e)); setList([]); });
  }, [scope]);

  useEffect(() => { load(); }, [load]);

  const cancel = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.patch(`/appointments/${toCancel.id}/cancel`);
      setMessage(data.message);
      setToCancel(null);
      load();
    } catch (err) {
      setError(errMsg(err));
      setToCancel(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h1 className="h3 mb-0">My appointments</h1>
        <Link to="/patient/book" className="btn btn-primary"><i className="bi bi-calendar2-plus me-2"></i>Book appointment</Link>
      </div>
      <ul className="nav nav-pills mb-3">
        {[['upcoming', 'Upcoming'], ['previous', 'Previous'], ['all', 'All']].map(([key, label]) => (
          <li className="nav-item" key={key}>
            <button className={`nav-link ${scope === key ? 'active' : ''}`} onClick={() => { setScope(key); setMessage(''); setError(''); }}>{label}</button>
          </li>
        ))}
      </ul>
      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-danger">{error}</div>}
      <div className="panel">
        {!list && <Loader />}
        {list && list.length === 0 && <div className="text-center text-muted py-4">No appointments to show here.</div>}
        {list && list.length > 0 && (
          <div className="table-responsive">
            <table className="table align-middle">
              <thead><tr><th>#</th><th>Doctor</th><th>Date</th><th>Time</th><th>Status</th><th>Doctor's note</th><th></th></tr></thead>
              <tbody>
                {list.map((a) => (
                  <tr key={a.id}>
                    <td>{a.id}</td>
                    <td><div className="fw-semibold">{a.doctor_name}</div><div className="small text-muted">{a.department_name}</div></td>
                    <td>{formatDate(a.appointment_date)}</td>
                    <td>{formatTime(a.appointment_time)}</td>
                    <td><StatusBadge status={a.status} /></td>
                    <td className="small text-muted" style={{ maxWidth: 200 }}>{a.doctor_note || '-'}</td>
                    <td className="text-end">
                      {['Pending', 'Confirmed', 'Completed'].includes(a.status) && (
                        <button className="btn btn-outline-secondary btn-sm me-1" onClick={() => receipt(a)} title="Download appointment confirmation (PDF)"><i className="bi bi-file-earmark-pdf me-1"></i>PDF</button>
                      )}
                      {a.status === 'Completed' && (
                        <button className="btn btn-outline-warning btn-sm me-1" onClick={() => setToReview(a)}>
                          {a.review_rating ? <><StarRating value={a.review_rating} size="0.8rem" /> Edit review</> : <><i className="bi bi-star me-1"></i>Rate</>}
                        </button>
                      )}
                      {a.has_prescription ? <Link to="/patient/prescriptions" className="btn btn-outline-primary btn-sm me-1">Prescription</Link> : null}
                      {['Pending', 'Confirmed'].includes(a.status) && !isPastDate(a.appointment_date) && (
                        <button className="btn btn-outline-danger btn-sm" onClick={() => setToCancel(a)}>Cancel</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {toReview && (
        <ReviewModal appointment={toReview} onClose={() => setToReview(null)}
          onSaved={(text) => { setToReview(null); setMessage(text); load(); }} />
      )}
      <ConfirmModal show={Boolean(toCancel)} title="Cancel this appointment?" variant="danger" confirmText="Yes, cancel it" busy={busy}
        message={toCancel && `Your appointment with ${toCancel.doctor_name} on ${formatDate(toCancel.appointment_date)} at ${formatTime(toCancel.appointment_time)} will be cancelled and the slot will open up for other patients.`}
        onConfirm={cancel} onCancel={() => setToCancel(null)} />
    </>
  );
}

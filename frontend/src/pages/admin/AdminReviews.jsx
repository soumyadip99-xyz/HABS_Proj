import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../../services/api.js';
import Loader from '../../components/Loader.jsx';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import StarRating from '../../components/StarRating.jsx';
import { formatDate } from '../../utils/format.js';

export default function AdminReviews() {
  const [status, setStatus] = useState('all');
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setList(null);
    api.get('/reviews/admin', { params: { status } }).then(({ data }) => setList(data.reviews)).catch((e) => { setError(errMsg(e)); setList([]); });
  }, [status]);
  useEffect(() => { load(); }, [load]);

  const toggle = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.patch(`/reviews/admin/${target.id}/visibility`, { hidden: !target.is_hidden });
      setMessage(data.message);
      setTarget(null);
      load();
    } catch (err) {
      setError(errMsg(err));
      setTarget(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h1 className="h3 mb-1">Patient reviews</h1>
      <p className="text-muted">Hide a review that is abusive or inappropriate. Hidden reviews are not shown to the public and do not count toward a doctor's rating. You can show them again at any time.</p>
      <ul className="nav nav-pills mb-3">
        {[['all', 'All'], ['visible', 'Visible'], ['hidden', 'Hidden']].map(([k, label]) => (
          <li className="nav-item" key={k}><button className={`nav-link ${status === k ? 'active' : ''}`} onClick={() => { setStatus(k); setMessage(''); setError(''); }}>{label}</button></li>
        ))}
      </ul>
      {message && <div className="alert alert-success py-2">{message}</div>}
      {error && <div className="alert alert-danger py-2">{error}</div>}
      <div className="panel">
        {!list && <Loader />}
        {list && list.length === 0 && <div className="text-center text-muted py-4">No reviews here.</div>}
        {list && list.length > 0 && (
          <div className="table-responsive">
            <table className="table align-middle">
              <thead><tr><th>Visit</th><th>Doctor</th><th>Patient</th><th>Rating</th><th>Comment</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id}>
                    <td className="text-nowrap">{formatDate(r.appointment_date)}</td>
                    <td>{r.doctor_name}</td>
                    <td>{r.patient_name}</td>
                    <td><StarRating value={r.rating} /></td>
                    <td className="small" style={{ maxWidth: 280, whiteSpace: 'pre-wrap' }}>{r.comment || <span className="text-muted">-</span>}</td>
                    <td>{r.is_hidden ? <span className="badge text-bg-secondary">Hidden</span> : <span className="badge text-bg-success">Visible</span>}</td>
                    <td className="text-end"><button className={`btn btn-sm ${r.is_hidden ? 'btn-outline-primary' : 'btn-outline-danger'}`} onClick={() => setTarget(r)}>{r.is_hidden ? 'Show' : 'Hide'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <ConfirmModal show={Boolean(target)} title={target?.is_hidden ? 'Show this review again?' : 'Hide this review?'} variant={target?.is_hidden ? 'primary' : 'danger'} confirmText={target?.is_hidden ? 'Show review' : 'Hide review'} busy={busy}
        message={target?.is_hidden ? 'It will be visible to everyone and count toward the doctor\'s rating again.' : 'It will disappear from the public doctor page and from the rating average. The patient still has it.'}
        onConfirm={toggle} onCancel={() => setTarget(null)} />
    </>
  );
}

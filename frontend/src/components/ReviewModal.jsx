import { useEffect, useState } from 'react';
import api, { errMsg } from '../services/api.js';
import Modal from './Modal.jsx';
import Loader from './Loader.jsx';

// Lets a patient rate a COMPLETED visit: 1-5 stars + optional comment. Also edit or delete the review.
export default function ReviewModal({ appointment, onClose, onSaved }) {
  const [loading, setLoading] = useState(true);
  const [existing, setExisting] = useState(false);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/reviews/appointments/${appointment.id}`)
      .then(({ data }) => {
        if (data.review) { setExisting(true); setRating(data.review.rating); setText(data.review.comment || ''); }
      })
      .catch((e) => setError(errMsg(e)))
      .finally(() => setLoading(false));
  }, [appointment.id]);

  const save = async () => {
    if (!rating) { setError('Please choose a rating from 1 to 5 stars'); return; }
    setBusy(true);
    setError('');
    try {
      const { data } = await api.put(`/reviews/appointments/${appointment.id}`, { rating, comment: text });
      onSaved(data.message, rating);
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      const { data } = await api.delete(`/reviews/appointments/${appointment.id}`);
      onSaved(data.message, null);
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  const shown = hover || rating;
  return (
    <Modal show title={`Rate ${appointment.doctor_name}`} onClose={onClose}
      footer={(
        <>
          {existing && <button className="btn btn-outline-danger me-auto" onClick={remove} disabled={busy}>Delete review</button>}
          <button className="btn btn-light" onClick={onClose} disabled={busy}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={busy || loading}>{busy && <span className="spinner-border spinner-border-sm me-2"></span>}{existing ? 'Update review' : 'Submit review'}</button>
        </>
      )}>
      {loading ? <Loader /> : (
        <>
          {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
          <p className="text-muted small">Your review is shown publicly with your first name and last initial only.</p>
          <div className="star-input" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
                className={`star-btn ${shown >= n ? 'on' : ''}`} onMouseEnter={() => setHover(n)} onClick={() => setRating(n)}>
                <i className={`bi ${shown >= n ? 'bi-star-fill' : 'bi-star'}`}></i>
              </button>
            ))}
          </div>
          <label className="form-label mt-3" htmlFor="rv-text">Comment (optional)</label>
          <textarea id="rv-text" className="form-control" rows="3" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="How was your visit?" />
          <div className="form-text text-end">{text.length}/1000</div>
        </>
      )}
    </Modal>
  );
}

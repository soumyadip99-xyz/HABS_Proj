import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../services/api.js';
import StarRating from './StarRating.jsx';
import Loader from './Loader.jsx';

const ago = (ts) => new Date(ts * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

// Average, star breakdown and patient comments for one doctor. Public data - works without a login.
export default function DoctorReviews({ doctorId }) {
  const [summary, setSummary] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (p) => {
    setBusy(true);
    try {
      const { data } = await api.get(`/reviews/doctor/${doctorId}`, { params: { page: p, limit: 5 } });
      setSummary(data.summary);
      setReviews((prev) => (p === 1 ? data.reviews : [...prev, ...data.reviews]));
      setMore(data.hasMore);
      setPage(p);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }, [doctorId]);

  useEffect(() => { load(1); }, [load]);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!summary) return <Loader />;

  return (
    <div className="info-card mt-3">
      <h5 className="mb-3">Patient reviews</h5>
      {summary.count === 0 ? (
        <p className="text-muted mb-0">No reviews yet. Patients can leave a review after a completed visit.</p>
      ) : (
        <>
          <div className="row g-3 align-items-center mb-3">
            <div className="col-sm-4 text-center">
              <div className="display-5 fw-bold text-primary">{summary.average.toFixed(1)}</div>
              <StarRating value={summary.average} size="1.2rem" />
              <div className="small text-muted">{summary.count} review{summary.count === 1 ? '' : 's'}</div>
            </div>
            <div className="col-sm-8">
              {[5, 4, 3, 2, 1].map((n) => (
                <div className="d-flex align-items-center gap-2 small" key={n}>
                  <span style={{ width: 28 }}>{n} <i className="bi bi-star-fill stars"></i></span>
                  <div className="progress flex-grow-1" style={{ height: 8 }} role="progressbar" aria-label={`${n} star reviews`} aria-valuenow={summary.distribution[n]} aria-valuemin="0" aria-valuemax={summary.count}>
                    <div className="progress-bar" style={{ width: `${(summary.distribution[n] / summary.count) * 100}%` }}></div>
                  </div>
                  <span style={{ width: 24 }} className="text-end text-muted">{summary.distribution[n]}</span>
                </div>
              ))}
            </div>
          </div>
          {reviews.map((r, i) => (
            <div className="review-item" key={`${r.ts}-${i}`}>
              <div className="d-flex justify-content-between flex-wrap">
                <span className="fw-semibold">{r.patient}</span>
                <span className="small text-muted">{ago(r.ts)}</span>
              </div>
              <StarRating value={r.rating} />
              {r.comment && <p className="mb-0 mt-1" style={{ whiteSpace: 'pre-wrap' }}>{r.comment}</p>}
            </div>
          ))}
          {more && <button className="btn btn-outline-primary btn-sm mt-2" onClick={() => load(page + 1)} disabled={busy}>Show more reviews</button>}
        </>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../../services/api.js';
import Loader from '../../components/Loader.jsx';
import DoctorReviews from '../../components/DoctorReviews.jsx';
import StarRating from '../../components/StarRating.jsx';
import ProfilePhotoUploader from '../../components/ProfilePhotoUploader.jsx';
import { DAY_NAMES, formatTime, money } from '../../utils/format.js';

export default function DoctorProfile() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = () => api.get('/doctors/me').then((res) => setData(res.data)).catch((e) => setError(errMsg(e)));
  useEffect(() => { load(); }, []);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!data) return <Loader />;
  const d = data.doctor;

  return (
    <>
      <h1 className="h3 mb-3">My profile</h1>
      <div className="row g-3">
        <div className="col-lg-4">
          <div className="panel text-center">
            <ProfilePhotoUploader name={d.name} currentUrl={d.photo_url} onChanged={load} />
            <h2 className="h4 mt-3 mb-1">{d.name}</h2>
            <div className="text-primary fw-semibold">{d.specialization}</div>
            <div className="text-muted small">{d.qualification}</div>
            <div className="small mt-2">
              {Number(d.rating_count) > 0
                ? <><StarRating value={d.rating_avg} /> <strong>{Number(d.rating_avg).toFixed(1)}</strong> <span className="text-muted">({d.rating_count} reviews)</span></>
                : <span className="text-muted">No reviews yet</span>}
            </div>
          </div>
        </div>
        <div className="col-lg-8">
          <div className="panel mb-3">
            <div className="row g-3">
              <div className="col-md-6"><div className="text-muted small">Email</div>{d.email}</div>
              <div className="col-md-6"><div className="text-muted small">Phone</div>{d.phone || '-'}</div>
              <div className="col-md-4"><div className="text-muted small">Department</div>{d.department_name}</div>
              <div className="col-md-4"><div className="text-muted small">Experience</div>{d.experience_years} years</div>
              <div className="col-md-4"><div className="text-muted small">Consultation fee</div>{money(d.consultation_fee)}</div>
              {d.bio && <div className="col-12"><div className="text-muted small">About</div>{d.bio}</div>}
            </div>
          </div>
          <div className="panel">
            <h5>Working schedule</h5>
            <table className="table mb-2">
              <tbody>
                {data.schedule.map((s) => (
                  <tr key={s.day_of_week}><td>{DAY_NAMES[s.day_of_week]}</td><td>{formatTime(s.start_time)} - {formatTime(s.end_time)}</td></tr>
                ))}
                {data.schedule.length === 0 && <tr><td className="text-muted">No schedule set.</td></tr>}
              </tbody>
            </table>
            <div className="small text-muted">Slot length: {d.slot_duration_minutes} minutes. Manage your working hours and leave under <Link to="/doctor/schedule">My schedule</Link>. To change other profile details, please contact the hospital administrator.</div>
          </div>
          <DoctorReviews doctorId={d.id} />
        </div>
      </div>
    </>
  );
}

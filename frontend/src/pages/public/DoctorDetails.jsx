import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import api, { errMsg } from '../../services/api.js';
import Avatar from '../../components/Avatar.jsx';
import Loader from '../../components/Loader.jsx';
import DoctorReviews from '../../components/DoctorReviews.jsx';
import { DAY_NAMES, formatTime, money } from '../../utils/format.js';

export default function DoctorDetails() {
  const { id } = useParams();
  const { pathname } = useLocation();
  const embedded = pathname.startsWith('/patient');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setData(null);
    api.get(`/doctors/${id}`).then((res) => setData(res.data)).catch((e) => setError(errMsg(e)));
  }, [id]);

  const backLink = embedded ? '/patient/doctors' : '/doctors';
  const body = (
    <>
      <Link to={backLink} className="small"><i className="bi bi-arrow-left"></i> Back to doctors</Link>
      {error && <div className="alert alert-danger mt-3">{error}</div>}
      {!data && !error && <Loader />}
      {data && (
        <div className="row g-4 mt-1">
          <div className="col-lg-4">
            <div className="info-card text-center">
              <Avatar name={data.doctor.name} src={data.doctor.photo_url} size={140} />
              <h2 className="h3 mt-3 mb-1">{data.doctor.name}</h2>
              <div className="text-primary fw-semibold">{data.doctor.specialization}</div>
              <div className="text-muted small mb-3">{data.doctor.qualification}</div>
              <Link to={`/patient/book?doctor=${data.doctor.id}`} className="btn btn-primary w-100">
                <i className="bi bi-calendar2-plus me-2"></i>Book appointment
              </Link>
            </div>
          </div>
          <div className="col-lg-8">
            <div className="info-card mb-3">
              <h5 className="mb-3">Doctor details</h5>
              <div className="row g-3">
                <div className="col-6 col-md-3"><div className="text-muted small">Department</div><div className="fw-semibold">{data.doctor.department_name}</div></div>
                <div className="col-6 col-md-3"><div className="text-muted small">Experience</div><div className="fw-semibold">{data.doctor.experience_years} years</div></div>
                <div className="col-6 col-md-3"><div className="text-muted small">Consultation fee</div><div className="fw-semibold">{money(data.doctor.consultation_fee)}</div></div>
                <div className="col-6 col-md-3"><div className="text-muted small">Slot length</div><div className="fw-semibold">{data.doctor.slot_duration_minutes} minutes</div></div>
              </div>
              {data.doctor.bio && <p className="mt-3 mb-0">{data.doctor.bio}</p>}
            </div>
            <div className="info-card">
              <h5 className="mb-3">Available schedule</h5>
              {data.schedule.length === 0 ? (
                <p className="text-muted mb-0">No working hours have been set for this doctor yet.</p>
              ) : (
                <div className="table-responsive">
                  <table className="table align-middle mb-0">
                    <thead><tr><th>Day</th><th>Working hours</th></tr></thead>
                    <tbody>
                      {data.schedule.map((s) => (
                        <tr key={s.day_of_week}><td>{DAY_NAMES[s.day_of_week]}</td><td>{formatTime(s.start_time)} - {formatTime(s.end_time)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <DoctorReviews doctorId={data.doctor.id} />
          </div>
        </div>
      )}
    </>
  );
  return embedded ? body : <section className="section"><div className="container">{body}</div></section>;
}

import { Link } from 'react-router-dom';
import Avatar from './Avatar.jsx';
import StarRating from './StarRating.jsx';
import { money, nextAvailableText } from '../utils/format.js';

export default function DoctorCard({ doctor, embedded = false }) {
  const profileLink = embedded ? `/patient/doctors/${doctor.id}` : `/doctors/${doctor.id}`;
  return (
    <div className="doctor-card d-flex flex-column">
      <div className="doctor-top">
        <Avatar name={doctor.name} src={doctor.photo_url} size={88} />
      </div>
      <div className="p-3 d-flex flex-column flex-grow-1">
        <h5 className="mb-1">{doctor.name}</h5>
        <div className="text-primary fw-semibold small mb-1">{doctor.specialization}</div>
        <div className="text-muted small">{doctor.qualification}</div>
        <div className="text-muted small mb-2">{doctor.experience_years} years of experience</div>
        <div className="small mb-3">
          {Number(doctor.rating_count) > 0
            ? <><StarRating value={doctor.rating_avg} /> <span className="fw-semibold">{Number(doctor.rating_avg).toFixed(1)}</span> <span className="text-muted">({doctor.rating_count})</span></>
            : <span className="text-muted">No reviews yet</span>}
        </div>
        <div className="mb-2"><span className="fee-chip">Consultation {money(doctor.consultation_fee)}</span></div>
        {doctor.next_available !== undefined && (
          <div className={`small mb-3 ${doctor.next_available ? 'text-success' : 'text-muted'}`}>
            <i className="bi bi-clock me-1"></i>
            {doctor.next_available ? <>Next available: <strong>{nextAvailableText(doctor.next_available)}</strong></> : 'No free slots in the next 60 days'}
          </div>
        )}
        <div className="d-flex gap-2 mt-auto">
          <Link to={profileLink} className="btn btn-outline-primary btn-sm flex-fill">View profile</Link>
          <Link to={`/patient/book?doctor=${doctor.id}`} className="btn btn-primary btn-sm flex-fill">Book appointment</Link>
        </div>
      </div>
    </div>
  );
}

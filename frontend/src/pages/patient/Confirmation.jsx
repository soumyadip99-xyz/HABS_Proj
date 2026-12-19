import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { errMsg } from '../../services/api.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import Loader from '../../components/Loader.jsx';
import { formatDate, formatTime, money } from '../../utils/format.js';
import { downloadFile } from '../../utils/download.js';

export default function Confirmation() {
  const { id } = useParams();
  const [appt, setAppt] = useState(null);
  const [error, setError] = useState('');
  const [dlError, setDlError] = useState('');

  useEffect(() => {
    api.get(`/appointments/${id}`).then(({ data }) => setAppt(data.appointment)).catch((e) => setError(errMsg(e)));
  }, [id]);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!appt) return <Loader />;

  return (
    <div className="panel mx-auto" style={{ maxWidth: 640 }}>
      <div className="text-center mb-4">
        <div className="stat-icon tone-ok mx-auto mb-3" style={{ width: 64, height: 64, fontSize: '2rem' }}><i className="bi bi-check-lg"></i></div>
        <h1 className="h3">Appointment booked</h1>
        <p className="text-muted mb-0">Your request has been sent to the doctor. You will see the status in your dashboard once they respond.</p>
      </div>
      <table className="table mb-4">
        <tbody>
          <tr><th scope="row" className="text-muted fw-normal">Booking number</th><td className="fw-semibold">#{appt.id}</td></tr>
          <tr><th scope="row" className="text-muted fw-normal">Doctor</th><td>{appt.doctor_name} ({appt.specialization})</td></tr>
          <tr><th scope="row" className="text-muted fw-normal">Department</th><td>{appt.department_name}</td></tr>
          <tr><th scope="row" className="text-muted fw-normal">Date</th><td>{formatDate(appt.appointment_date)}</td></tr>
          <tr><th scope="row" className="text-muted fw-normal">Time</th><td>{formatTime(appt.appointment_time)}</td></tr>
          <tr><th scope="row" className="text-muted fw-normal">Consultation fee</th><td>{money(appt.consultation_fee)} (pay at the hospital)</td></tr>
          <tr><th scope="row" className="text-muted fw-normal">Status</th><td><StatusBadge status={appt.status} /></td></tr>
        </tbody>
      </table>
      {dlError && <div className="alert alert-danger py-2">{dlError}</div>}
      <div className="d-flex gap-2 justify-content-center flex-wrap">
        <button className="btn btn-outline-secondary" onClick={() => downloadFile(`/appointments/${appt.id}/receipt`, `appointment-${appt.id}.pdf`).catch((e) => setDlError(errMsg(e)))}><i className="bi bi-file-earmark-pdf me-2"></i>Download PDF</button>
        <Link to="/patient/appointments" className="btn btn-primary">View my appointments</Link>
        <Link to="/patient" className="btn btn-outline-primary">Go to dashboard</Link>
      </div>
    </div>
  );
}

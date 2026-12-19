import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import StatCard from '../../components/StatCard.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import Loader from '../../components/Loader.jsx';
import { formatDate, formatTime } from '../../utils/format.js';

export default function PatientOverview() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [upcoming, setUpcoming] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.get('/appointments/my/stats'), api.get('/appointments/my', { params: { scope: 'upcoming' } })])
      .then(([s, a]) => { setStats(s.data.stats); setUpcoming(a.data.appointments.slice(0, 4)); })
      .catch((e) => setError(errMsg(e)));
  }, []);

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h1 className="h3 mb-0">Hello, {user.name.split(' ')[0]}</h1>
          <div className="text-muted">Here is a quick look at your appointments.</div>
        </div>
        <Link to="/patient/book" className="btn btn-primary"><i className="bi bi-calendar2-plus me-2"></i>Book appointment</Link>
      </div>
      {error && <div className="alert alert-danger">{error}</div>}
      {!stats && !error && <Loader />}
      {stats && (
        <div className="row g-3 mb-4">
          <div className="col-6 col-xl-3"><StatCard icon="bi-calendar-event" label="Upcoming" value={stats.upcoming} /></div>
          <div className="col-6 col-xl-3"><StatCard icon="bi-hourglass-split" label="Waiting for doctor" value={stats.pending} tone="warn" /></div>
          <div className="col-6 col-xl-3"><StatCard icon="bi-check2-circle" label="Completed" value={stats.completed} tone="ok" /></div>
          <div className="col-6 col-xl-3"><StatCard icon="bi-x-circle" label="Cancelled / rejected" value={stats.cancelled} tone="bad" /></div>
        </div>
      )}
      <div className="panel">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h5 className="mb-0">Upcoming appointments</h5>
          <Link to="/patient/appointments">View all</Link>
        </div>
        {upcoming && upcoming.length === 0 && (
          <div className="text-center text-muted py-4">
            You have no upcoming appointments. <Link to="/patient/book">Book one now</Link>.
          </div>
        )}
        {upcoming && upcoming.length > 0 && (
          <div className="table-responsive">
            <table className="table align-middle">
              <thead><tr><th>Doctor</th><th>Date</th><th>Time</th><th>Status</th></tr></thead>
              <tbody>
                {upcoming.map((a) => (
                  <tr key={a.id}>
                    <td><div className="fw-semibold">{a.doctor_name}</div><div className="small text-muted">{a.specialization}</div></td>
                    <td>{formatDate(a.appointment_date)}</td><td>{formatTime(a.appointment_time)}</td>
                    <td><StatusBadge status={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

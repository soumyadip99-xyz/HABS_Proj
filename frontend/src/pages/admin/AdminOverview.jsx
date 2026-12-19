import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../../services/api.js';
import StatCard from '../../components/StatCard.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import Loader from '../../components/Loader.jsx';
import { formatDate, formatTime } from '../../utils/format.js';

export default function AdminOverview() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/admin/stats').then((res) => setData(res.data)).catch((e) => setError(errMsg(e)));
  }, []);

  if (error) return <div className="alert alert-danger">{error}</div>;
  if (!data) return <Loader />;
  const s = data.stats;

  return (
    <>
      <h1 className="h3 mb-1">Admin dashboard</h1>
      <p className="text-muted">Live numbers from the hospital database.</p>
      <div className="row g-3 mb-4">
        <div className="col-6 col-xl-4"><StatCard icon="bi-people" label="Total patients" value={s.patients} /></div>
        <div className="col-6 col-xl-4"><StatCard icon="bi-person-vcard" label="Active doctors" value={s.doctors} /></div>
        <div className="col-6 col-xl-4"><StatCard icon="bi-building" label="Departments" value={s.departments} /></div>
        <div className="col-6 col-xl-4"><StatCard icon="bi-calendar3" label="Total appointments" value={s.appointments} /></div>
        <div className="col-6 col-xl-4"><StatCard icon="bi-hourglass-split" label="Pending requests" value={s.pending} tone="warn" /></div>
        <div className="col-6 col-xl-4"><StatCard icon="bi-calendar-day" label="Appointments today" value={s.today} tone="ok" /></div>
      </div>
      <div className="panel">
        <div className="d-flex justify-content-between align-items-center mb-3">
          <h5 className="mb-0">Latest bookings</h5>
          <Link to="/admin/appointments">Manage all</Link>
        </div>
        {data.recent.length === 0 ? <div className="text-muted text-center py-3">No appointments yet.</div> : (
          <div className="table-responsive">
            <table className="table align-middle">
              <thead><tr><th>#</th><th>Patient</th><th>Doctor</th><th>Date</th><th>Time</th><th>Status</th></tr></thead>
              <tbody>
                {data.recent.map((a) => (
                  <tr key={a.id}><td>{a.id}</td><td>{a.patient_name}</td><td>{a.doctor_name}</td><td>{formatDate(a.appointment_date)}</td><td>{formatTime(a.appointment_time)}</td><td><StatusBadge status={a.status} /></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

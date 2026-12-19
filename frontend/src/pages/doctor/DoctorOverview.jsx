import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import StatCard from '../../components/StatCard.jsx';
import DoctorAppointmentList from '../../components/DoctorAppointmentList.jsx';

export default function DoctorOverview() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const loadStats = useCallback(() => {
    api.get('/appointments/doctor/stats').then(({ data }) => setStats(data.stats)).catch((e) => setError(errMsg(e)));
  }, []);
  useEffect(() => { loadStats(); }, [loadStats]);

  const changed = () => { loadStats(); setRefreshKey((k) => k + 1); };

  return (
    <>
      <h1 className="h3 mb-1">Welcome, {user.name}</h1>
      <p className="text-muted">Your appointments at a glance.</p>
      {error && <div className="alert alert-danger">{error}</div>}
      <div className="row g-3 mb-4">
        <div className="col-6 col-xl-3"><StatCard icon="bi-calendar3" label="Total appointments" value={stats?.total} /></div>
        <div className="col-6 col-xl-3"><StatCard icon="bi-calendar-day" label="Today" value={stats?.today} tone="ok" /></div>
        <div className="col-6 col-xl-3"><StatCard icon="bi-calendar-event" label="Upcoming" value={stats?.upcoming} /></div>
        <div className="col-6 col-xl-3"><StatCard icon="bi-hourglass-split" label="Pending requests" value={stats?.pending} tone="warn" /></div>
      </div>
      <div className="mb-4"><DoctorAppointmentList scope="pending" title="Pending requests" onChanged={changed} refreshKey={refreshKey} emptyText="No pending requests. You are all caught up." /></div>
      <DoctorAppointmentList scope="today" title="Today's appointments" onChanged={changed} refreshKey={refreshKey} emptyText="No appointments scheduled for today." />
    </>
  );
}

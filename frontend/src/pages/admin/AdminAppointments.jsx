import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../../services/api.js';
import StatusBadge from '../../components/StatusBadge.jsx';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import Loader from '../../components/Loader.jsx';
import { formatDate, formatTime } from '../../utils/format.js';

const STATUSES = ['Pending', 'Confirmed', 'Rejected', 'Cancelled', 'Completed'];

export default function AdminAppointments() {
  const [filters, setFilters] = useState({ search: '', status: '', doctor_id: '', date: '' });
  const [list, setList] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/admin/doctors').then(({ data }) => setDoctors(data.doctors)).catch(() => {});
  }, []);

  const load = useCallback(() => {
    const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
    api.get('/admin/appointments', { params })
      .then(({ data }) => setList(data.appointments))
      .catch((e) => { setError(errMsg(e)); setList([]); });
  }, [filters]);

  // Reload shortly after the filters change (so typing in search does not spam the API).
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const set = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });

  const changeStatus = async (appt, status) => {
    if (status === appt.status) return;
    setMessage('');
    setError('');
    try {
      const { data } = await api.patch(`/appointments/${appt.id}/status`, { status });
      setMessage(`Appointment #${appt.id}: ${data.message}`);
      load();
    } catch (err) {
      setError(errMsg(err));
      load();
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      const { data } = await api.delete(`/admin/appointments/${toDelete.id}`);
      setMessage(data.message);
      load();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setToDelete(null);
      setBusy(false);
    }
  };

  return (
    <>
      <h1 className="h3 mb-3">All appointments</h1>
      <div className="row g-2 mb-3">
        <div className="col-md-4"><input className="form-control" placeholder="Search patient, doctor or booking #" value={filters.search} onChange={set('search')} aria-label="Search appointments" /></div>
        <div className="col-6 col-md-2">
          <select className="form-select" value={filters.status} onChange={set('status')} aria-label="Filter by status">
            <option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div className="col-6 col-md-3">
          <select className="form-select" value={filters.doctor_id} onChange={set('doctor_id')} aria-label="Filter by doctor">
            <option value="">All doctors</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
        <div className="col-8 col-md-2"><input type="date" className="form-control" value={filters.date} onChange={set('date')} aria-label="Filter by date" /></div>
        <div className="col-4 col-md-1"><button className="btn btn-light w-100" onClick={() => setFilters({ search: '', status: '', doctor_id: '', date: '' })}>Clear</button></div>
      </div>
      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-danger">{error}</div>}
      <div className="panel">
        {!list && <Loader />}
        {list && list.length === 0 && <div className="text-center text-muted py-4">No appointments match these filters.</div>}
        {list && list.length > 0 && (
          <div className="table-responsive">
            <table className="table align-middle">
              <thead><tr><th>#</th><th>Patient</th><th>Doctor</th><th>Date</th><th>Time</th><th>Status</th><th>Change status</th><th></th></tr></thead>
              <tbody>
                {list.map((a) => (
                  <tr key={a.id}>
                    <td>{a.id}</td>
                    <td><div className="fw-semibold">{a.patient_name}</div><div className="small text-muted">{a.patient_phone || a.patient_email}</div></td>
                    <td><div>{a.doctor_name}</div><div className="small text-muted">{a.department_name}</div></td>
                    <td>{formatDate(a.appointment_date)}</td>
                    <td>{formatTime(a.appointment_time)}</td>
                    <td><StatusBadge status={a.status} /></td>
                    <td style={{ minWidth: 140 }}>
                      <select className="form-select form-select-sm" value={a.status} onChange={(e) => changeStatus(a, e.target.value)} aria-label={`Change status of appointment ${a.id}`}>
                        {STATUSES.map((s) => <option key={s}>{s}</option>)}
                      </select>
                    </td>
                    <td className="text-end"><button className="btn btn-outline-danger btn-sm" onClick={() => setToDelete(a)} aria-label={`Delete appointment ${a.id}`}><i className="bi bi-trash"></i></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <ConfirmModal show={Boolean(toDelete)} variant="danger" title="Delete this appointment record?" confirmText="Delete" busy={busy}
        message={toDelete && `Booking #${toDelete.id} (${toDelete.patient_name} with ${toDelete.doctor_name}) will be removed permanently.`}
        onConfirm={remove} onCancel={() => setToDelete(null)} />
    </>
  );
}

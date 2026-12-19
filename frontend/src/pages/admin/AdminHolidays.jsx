import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../../services/api.js';
import Loader from '../../components/Loader.jsx';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import { formatDate, todayISO } from '../../utils/format.js';

export default function AdminHolidays() {
  const [list, setList] = useState(null);
  const [form, setForm] = useState({ date: '', name: '' });
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState(null);

  const load = useCallback(() => {
    api.get('/schedules/holidays').then(({ data }) => setList(data.holidays)).catch((e) => { setMessage({ type: 'danger', text: errMsg(e) }); setList([]); });
  }, []);
  useEffect(() => { load(); }, [load]);

  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const { data } = await api.post('/schedules/holidays', form);
      const warn = data.existing_appointments > 0
        ? ` Note: ${data.existing_appointments} active appointment${data.existing_appointments === 1 ? '' : 's'} already exist on this date. They were NOT cancelled - please review them under Appointments.`
        : '';
      setMessage({ type: data.existing_appointments > 0 ? 'warning' : 'success', text: data.message + warn });
      setForm({ date: '', name: '' });
      load();
    } catch (err) {
      setMessage({ type: 'danger', text: errMsg(err) });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      const { data } = await api.delete(`/schedules/holidays/${target.id}`);
      setMessage({ type: 'success', text: data.message });
      setTarget(null);
      load();
    } catch (err) {
      setMessage({ type: 'danger', text: errMsg(err) });
      setTarget(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h1 className="h3 mb-1">Hospital holidays</h1>
      <p className="text-muted">On these dates patients cannot book any doctor. Existing appointments are not cancelled automatically.</p>
      {message && <div className={`alert alert-${message.type}`} role="status">{message.text}</div>}
      <form className="panel mb-3" onSubmit={add}>
        <div className="row g-2 align-items-end">
          <div className="col-md-3"><label className="form-label small mb-1" htmlFor="h-date">Date</label>
            <input id="h-date" type="date" className="form-control" required min={todayISO()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
          <div className="col-md-6"><label className="form-label small mb-1" htmlFor="h-name">Name</label>
            <input id="h-name" className="form-control" required minLength={2} maxLength={120} placeholder="For example: Independence Day" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="col-md-3 d-grid"><button className="btn btn-primary" disabled={busy}>Add holiday</button></div>
        </div>
      </form>
      <div className="panel">
        {!list && <Loader />}
        {list && list.length === 0 && <div className="text-center text-muted py-3">No upcoming holidays.</div>}
        {list && list.length > 0 && (
          <ul className="list-group">
            {list.map((h) => (
              <li key={h.id} className="list-group-item d-flex justify-content-between align-items-center">
                <span><i className="bi bi-flag me-2"></i><strong>{formatDate(h.holiday_date)}</strong> - {h.name}</span>
                <button className="btn btn-outline-danger btn-sm" onClick={() => setTarget(h)}>Remove</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <ConfirmModal show={Boolean(target)} title="Remove this holiday?" confirmText="Remove holiday" variant="danger" busy={busy}
        message="Patients will be able to book on this date again." onConfirm={remove} onCancel={() => setTarget(null)} />
    </>
  );
}

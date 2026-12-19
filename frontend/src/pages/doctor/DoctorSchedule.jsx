import { useEffect, useState } from 'react';
import api, { errMsg } from '../../services/api.js';
import Loader from '../../components/Loader.jsx';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import ConflictModal from '../../components/ConflictModal.jsx';
import { DAY_NAMES, formatDate, todayISO } from '../../utils/format.js';

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const hhmm = (t) => String(t).slice(0, 5);

// The doctor manages their own weekly hours and leave. Anything that would clash with existing bookings
// stops and asks what to do with them first (ConflictModal) - nothing is changed silently.
export default function DoctorSchedule() {
  const [week, setWeek] = useState(null);       // { [day]: { on, start, end } }
  const [slotMinutes, setSlotMinutes] = useState(0);
  const [timeOff, setTimeOff] = useState([]);
  const [holidays, setHolidays] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(null);   // { details, what, retry(choice) }
  const [leave, setLeave] = useState({ start_date: '', end_date: '', reason: '' });
  const [removing, setRemoving] = useState(null);

  const load = async () => {
    try {
      const [s, o, h] = await Promise.all([api.get('/schedules/me'), api.get('/schedules/me/time-off'), api.get('/schedules/holidays')]);
      const w = {};
      ORDER.forEach((d) => { w[d] = { on: false, start: '09:00', end: '17:00' }; });
      s.data.schedule.forEach((r) => { w[r.day_of_week] = { on: true, start: hhmm(r.start_time), end: hhmm(r.end_time) }; });
      setWeek(w);
      setSlotMinutes(s.data.slotMinutes);
      setTimeOff(o.data.timeOff);
      setHolidays(h.data.holidays);
    } catch (e) {
      setError(errMsg(e));
    }
  };
  useEffect(() => { load(); }, []);

  const setDay = (d, changes) => setWeek({ ...week, [d]: { ...week[d], ...changes } });
  const weekProblem = week && ORDER.find((d) => week[d].on && (!week[d].start || !week[d].end || week[d].end <= week[d].start));

  // Runs `send(choice)`; if the server answers "409 CONFLICTS", asks the doctor and retries with their choice.
  const withConflicts = async (send, what, afterOk) => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { data } = await send(undefined);
      setConflict(null);
      afterOk(data);
    } catch (err) {
      if (err.response?.status === 409 && err.response.data?.code === 'CONFLICTS') {
        setConflict({ details: err.response.data.details, what, retry: async (choice) => {
          setBusy(true);
          try {
            const { data } = await send(choice);
            setConflict(null);
            afterOk(data);
          } catch (e2) {
            setConflict(null);
            setError(errMsg(e2));
          } finally {
            setBusy(false);
          }
        } });
      } else {
        setError(errMsg(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const summary = (data, base) => {
    const parts = [base];
    if (data.cancelled) parts.push(`${data.cancelled} appointment${data.cancelled === 1 ? ' was' : 's were'} cancelled and the patients were notified.`);
    if (data.kept) parts.push(`${data.kept} existing appointment${data.kept === 1 ? ' was' : 's were'} kept - please look after ${data.kept === 1 ? 'it' : 'them'} in Appointments.`);
    return parts.join(' ');
  };

  const saveWeek = () => {
    const schedule = ORDER.filter((d) => week[d].on).map((d) => ({ day_of_week: d, start_time: week[d].start, end_time: week[d].end }));
    withConflicts((affected) => api.put('/schedules/me', { schedule, affected }), 'working hours', (data) => { setMessage(summary(data, data.message)); load(); });
  };

  const addLeave = (e) => {
    e.preventDefault();
    withConflicts((affected) => api.post('/schedules/me/time-off', { ...leave, affected }), 'leave', (data) => {
      setMessage(summary(data, data.message));
      setLeave({ start_date: '', end_date: '', reason: '' });
      load();
    });
  };

  const removeLeave = async () => {
    setBusy(true);
    try {
      const { data } = await api.delete(`/schedules/me/time-off/${removing.id}`);
      setMessage(data.message);
      setRemoving(null);
      load();
    } catch (err) {
      setError(errMsg(err));
      setRemoving(null);
    } finally {
      setBusy(false);
    }
  };

  if (!week) return error ? <div className="alert alert-danger">{error}</div> : <Loader />;
  const noDays = ORDER.every((d) => !week[d].on);

  return (
    <>
      <h1 className="h3 mb-1">My schedule</h1>
      <p className="text-muted">Set the days and hours you see patients, and add leave. Patients can only book inside these hours.</p>
      {message && <div className="alert alert-success" role="status">{message}</div>}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      <div className="panel mb-4">
        <h5 className="mb-1">Weekly working hours</h5>
        <p className="small text-muted">Each appointment slot is {slotMinutes} minutes (set by the hospital administrator).</p>
        {ORDER.map((d) => (
          <div className="schedule-row" key={d}>
            <div className="form-check form-switch" style={{ minWidth: 150 }}>
              <input className="form-check-input" type="checkbox" role="switch" id={`day-${d}`} checked={week[d].on} onChange={(e) => setDay(d, { on: e.target.checked })} />
              <label className="form-check-label fw-semibold" htmlFor={`day-${d}`}>{DAY_NAMES[d]}</label>
            </div>
            {week[d].on ? (
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <input type="time" className={`form-control form-control-sm ${weekProblem === d ? 'is-invalid' : ''}`} style={{ width: 130 }} value={week[d].start} onChange={(e) => setDay(d, { start: e.target.value })} aria-label={`${DAY_NAMES[d]} start time`} />
                <span>to</span>
                <input type="time" className={`form-control form-control-sm ${weekProblem === d ? 'is-invalid' : ''}`} style={{ width: 130 }} value={week[d].end} onChange={(e) => setDay(d, { end: e.target.value })} aria-label={`${DAY_NAMES[d]} end time`} />
                {weekProblem === d && <span className="small text-danger">End time must be after the start time</span>}
              </div>
            ) : <span className="text-muted small">Not working</span>}
          </div>
        ))}
        {noDays && <div className="alert alert-warning py-2 mt-3 mb-0">No working days selected - patients will not be able to book you at all. For a break, use "Leave" below instead.</div>}
        <button className="btn btn-primary mt-3" onClick={saveWeek} disabled={busy || weekProblem !== undefined}>
          {busy && <span className="spinner-border spinner-border-sm me-2"></span>}Save working hours
        </button>
      </div>

      <div className="panel mb-4">
        <h5 className="mb-1">Leave and time off</h5>
        <p className="small text-muted">Patients cannot book you on these dates.</p>
        <form className="row g-2 align-items-end mb-3" onSubmit={addLeave}>
          <div className="col-6 col-md-3"><label className="form-label small mb-1" htmlFor="l-from">From</label>
            <input id="l-from" type="date" className="form-control" min={todayISO()} required value={leave.start_date} onChange={(e) => setLeave({ ...leave, start_date: e.target.value, end_date: leave.end_date && leave.end_date < e.target.value ? e.target.value : leave.end_date })} /></div>
          <div className="col-6 col-md-3"><label className="form-label small mb-1" htmlFor="l-to">To (last day)</label>
            <input id="l-to" type="date" className="form-control" min={leave.start_date || todayISO()} required value={leave.end_date} onChange={(e) => setLeave({ ...leave, end_date: e.target.value })} /></div>
          <div className="col-md-4"><label className="form-label small mb-1" htmlFor="l-why">Reason (optional)</label>
            <input id="l-why" className="form-control" maxLength={200} placeholder="Conference, personal, ..." value={leave.reason} onChange={(e) => setLeave({ ...leave, reason: e.target.value })} /></div>
          <div className="col-md-2 d-grid"><button className="btn btn-outline-primary" disabled={busy}>Add leave</button></div>
        </form>
        {timeOff.length === 0 ? <div className="text-muted small">No upcoming leave.</div> : (
          <ul className="list-group">
            {timeOff.map((t) => (
              <li className="list-group-item d-flex justify-content-between align-items-center flex-wrap gap-2" key={t.id}>
                <span><i className="bi bi-calendar-x me-2"></i><strong>{formatDate(t.start_date)}{String(t.start_date).slice(0, 10) === String(t.end_date).slice(0, 10) ? '' : ` - ${formatDate(t.end_date)}`}</strong>{t.reason && <span className="text-muted"> - {t.reason}</span>}</span>
                <button className="btn btn-outline-danger btn-sm" onClick={() => setRemoving(t)}>Remove</button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="panel">
        <h5 className="mb-1">Hospital holidays</h5>
        <p className="small text-muted">Set by the administrator. The hospital is closed on these dates.</p>
        {holidays.length === 0 ? <div className="text-muted small">No upcoming holidays.</div> : (
          <ul className="list-unstyled mb-0">{holidays.map((h) => <li key={h.id} className="mb-1"><i className="bi bi-flag me-2"></i><strong>{formatDate(h.holiday_date)}</strong> - {h.name}</li>)}</ul>
        )}
      </div>

      <ConflictModal details={conflict?.details} what={conflict?.what} busy={busy} onChoose={(c) => conflict.retry(c)} onClose={() => setConflict(null)} />
      <ConfirmModal show={Boolean(removing)} title="Remove this leave?" confirmText="Remove leave" busy={busy}
        message="Patients will be able to book you on these dates again, following your normal weekly hours." onConfirm={removeLeave} onCancel={() => setRemoving(null)} />
    </>
  );
}

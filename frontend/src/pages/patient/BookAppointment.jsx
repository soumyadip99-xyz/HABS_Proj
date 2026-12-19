import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api, { errMsg } from '../../services/api.js';
import Avatar from '../../components/Avatar.jsx';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import Loader from '../../components/Loader.jsx';
import { formatDate, formatDayShort, formatTime, money, todayISO } from '../../utils/format.js';

export default function BookAppointment() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const preselected = params.get('doctor');

  const [departments, setDepartments] = useState([]);
  const [doctors, setDoctors] = useState(null);
  const [deptId, setDeptId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState('');
  const [slotData, setSlotData] = useState(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [days, setDays] = useState(null);
  const [time, setTime] = useState('');
  const [reason, setReason] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Load departments + doctors once. If the page was opened from a doctor card, preselect that doctor.
  useEffect(() => {
    Promise.all([api.get('/departments'), api.get('/doctors')])
      .then(([dep, doc]) => {
        setDepartments(dep.data.departments);
        setDoctors(doc.data.doctors);
        const match = doc.data.doctors.find((d) => String(d.id) === preselected);
        if (match) { setDeptId(String(match.department_id)); setDoctorId(String(match.id)); }
      })
      .catch((e) => { setError(errMsg(e)); setDoctors([]); });
  }, [preselected]);

  const loadSlots = (docId, day) => {
    setSlotsLoading(true);
    api.get(`/schedules/${docId}/slots`, { params: { date: day } })
      .then(({ data }) => setSlotData(data))
      .catch((e) => { setSlotData(null); setError(errMsg(e)); })
      .finally(() => setSlotsLoading(false));
  };

  // The next 14 days at a glance (free slots, leave, holidays) for the chosen doctor.
  const loadDays = (docId) => {
    api.get(`/schedules/${docId}/availability`, { params: { days: 14 } }).then(({ data }) => setDays(data.days)).catch(() => setDays(null));
  };
  useEffect(() => {
    setDays(null);
    if (doctorId) loadDays(doctorId);
  }, [doctorId]);

  // Whenever doctor or date changes, fetch that day's availability.
  useEffect(() => {
    setTime('');
    setSlotData(null);
    if (doctorId && date) loadSlots(doctorId, date);
  }, [doctorId, date]);

  const doctor = doctors?.find((d) => String(d.id) === doctorId);
  const visibleDoctors = (doctors || []).filter((d) => !deptId || String(d.department_id) === deptId);

  const chooseDepartment = (value) => {
    setDeptId(value);
    if (doctor && value && String(doctor.department_id) !== value) setDoctorId('');
  };

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/appointments', {
        doctor_id: Number(doctorId), appointment_date: date, appointment_time: time, reason,
      });
      navigate(`/patient/confirmation/${data.appointment.id}`);
    } catch (err) {
      setError(errMsg(err));
      setConfirmOpen(false);
      setBusy(false);
      setTime('');
      if (doctorId && date) loadSlots(doctorId, date); // show the latest availability
      if (doctorId) loadDays(doctorId);
    }
  };

  if (!doctors) return error ? <div className="alert alert-danger">{error}</div> : <Loader />;

  return (
    <>
      <h1 className="h3 mb-1">Book an appointment</h1>
      <p className="text-muted">Choose a department, a doctor and a time that works for you.</p>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      <div className="panel mb-3">
        <h5><span className="step-badge me-2">1</span>Department</h5>
        <select className="form-select" value={deptId} onChange={(e) => chooseDepartment(e.target.value)} aria-label="Department">
          <option value="">All departments</option>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>

      <div className="panel mb-3">
        <h5><span className="step-badge me-2">2</span>Doctor</h5>
        {visibleDoctors.length === 0 && <p className="text-muted mb-0">No doctors are available in this department right now.</p>}
        <div className="row g-2">
          {visibleDoctors.map((d) => (
            <div className="col-md-6 col-xl-4" key={d.id}>
              <button type="button" className={`doctor-option ${String(d.id) === doctorId ? 'selected' : ''}`} onClick={() => setDoctorId(String(d.id))}>
                <Avatar name={d.name} src={d.photo_url} size={48} />
                <span>
                  <span className="d-block fw-semibold">{d.name}</span>
                  <span className="d-block small text-muted">{d.specialization} - {money(d.consultation_fee)}</span>
                </span>
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="panel mb-3">
        <h5><span className="step-badge me-2">3</span>Date and time</h5>
        {!doctor ? (
          <p className="text-muted mb-0">Select a doctor first.</p>
        ) : (
          <>
            {days && (
              <div className="mb-3">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <span className="fw-semibold small">Next 14 days</span>
                  {days.find((x) => x.working && x.free > 0) && (
                    <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setDate(days.find((x) => x.working && x.free > 0).date)}>Jump to the first available day</button>
                  )}
                </div>
                <div className="day-strip">
                  {days.map((x) => {
                    const open = x.working && x.free > 0;
                    const label = open ? `${x.free} free` : x.reason === 'leave' ? 'On leave' : x.reason === 'holiday' ? 'Holiday' : x.working ? 'Full' : 'Closed';
                    return (
                      <button key={x.date} type="button" disabled={!open} className={`day-chip ${date === x.date ? 'selected' : ''}`}
                        title={x.note ? `${label}: ${x.note}` : label} aria-label={`${formatDayShort(x.date)}, ${label}`} onClick={() => setDate(x.date)}>
                        <span className="d-block fw-semibold">{formatDayShort(x.date)}</span>
                        <span className="d-block small">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="row mb-3">
              <div className="col-sm-6 col-md-4">
                <label className="form-label" htmlFor="b-date">Appointment date</label>
                <input id="b-date" type="date" className="form-control" min={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
            </div>
            {!date && <p className="text-muted mb-0">Pick a date to see available time slots.</p>}
            {slotsLoading && <Loader text="Checking availability..." />}
            {date && !slotsLoading && slotData && !slotData.working && (
              <div className="alert alert-warning mb-0">
                {slotData.reason === 'holiday' ? `The hospital is closed on this date${slotData.note ? ` (${slotData.note})` : ''}.`
                  : slotData.reason === 'leave' ? `${doctor.name} is on leave on this date.`
                    : `${doctor.name} does not see patients on this day.`} Please choose another date.
              </div>
            )}
            {date && !slotsLoading && slotData?.working && (
              <>
                <div className="slot-grid">
                  {slotData.slots.map((s) => (
                    <button key={s.time} type="button" disabled={!s.available} className={`slot-btn ${time === s.time ? 'selected' : ''}`}
                      title={s.booked ? 'Already booked' : s.past ? 'Time has passed' : 'Available'} onClick={() => setTime(s.time)}>
                      {formatTime(s.time)}
                    </button>
                  ))}
                </div>
                {slotData.slots.every((s) => !s.available) && <div className="alert alert-warning mt-3 mb-0">All slots are taken for this day. Please try another date.</div>}
              </>
            )}
          </>
        )}
      </div>

      <div className="panel mb-3">
        <h5><span className="step-badge me-2">4</span>Reason for visit <span className="text-muted fs-6 fw-normal">(optional)</span></h5>
        <textarea className="form-control" rows="3" maxLength="500" placeholder="For example: fever for 3 days" value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>

      <button className="btn btn-primary btn-lg" disabled={!doctor || !date || !time} onClick={() => setConfirmOpen(true)}>
        Review and confirm
      </button>

      <ConfirmModal show={confirmOpen} title="Confirm your appointment" confirmText="Confirm booking" busy={busy} onConfirm={confirm} onCancel={() => setConfirmOpen(false)}>
        {doctor && (
          <ul className="list-unstyled mb-0">
            <li className="mb-2"><span className="text-muted">Doctor:</span> <strong>{doctor.name}</strong> ({doctor.specialization})</li>
            <li className="mb-2"><span className="text-muted">Date:</span> <strong>{formatDate(date)}</strong></li>
            <li className="mb-2"><span className="text-muted">Time:</span> <strong>{formatTime(time)}</strong></li>
            <li className="mb-2"><span className="text-muted">Consultation fee:</span> <strong>{money(doctor.consultation_fee)}</strong> (paid at the hospital)</li>
            {reason && <li><span className="text-muted">Reason:</span> {reason}</li>}
          </ul>
        )}
      </ConfirmModal>
    </>
  );
}

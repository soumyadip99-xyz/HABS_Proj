import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../../services/api.js';
import Avatar from '../../components/Avatar.jsx';
import Modal from '../../components/Modal.jsx';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import Loader from '../../components/Loader.jsx';
import { DAY_NAMES, money } from '../../utils/format.js';

const EMPTY = {
  name: '', email: '', phone: '', password: '', department_id: '', qualification: '', specialization: '',
  experience_years: 0, consultation_fee: 0, slot_duration_minutes: 30, bio: '', photo_url: '',
};

// Monday-Friday on by default
const defaultSchedule = () =>
  DAY_NAMES.map((_, day) => ({ day_of_week: day, enabled: day >= 1 && day <= 5, start_time: '10:00', end_time: '16:00' }));

const scheduleFromDoctor = (d) =>
  DAY_NAMES.map((_, day) => {
    const s = d.schedule.find((x) => x.day_of_week === day);
    return s
      ? { day_of_week: day, enabled: true, start_time: s.start_time.slice(0, 5), end_time: s.end_time.slice(0, 5) }
      : { day_of_week: day, enabled: false, start_time: '10:00', end_time: '16:00' };
  });

export default function AdminDoctors() {
  const [doctors, setDoctors] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [editing, setEditing] = useState(null); // null | 'new' | doctor object
  const [form, setForm] = useState(EMPTY);
  const [schedule, setSchedule] = useState(defaultSchedule());
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [toggle, setToggle] = useState(null); // doctor to (de)activate
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.get('/admin/doctors').then(({ data }) => setDoctors(data.doctors)).catch((e) => { setError(errMsg(e)); setDoctors([]); });
  }, []);

  useEffect(() => {
    load();
    api.get('/admin/departments').then(({ data }) => setDepartments(data.departments)).catch(() => {});
  }, [load]);

  const openNew = () => {
    setForm({ ...EMPTY, department_id: departments.find((d) => d.is_active)?.id || '' });
    setSchedule(defaultSchedule());
    setFormError('');
    setEditing('new');
  };

  const openEdit = (d) => {
    setForm({
      name: d.name, email: d.email, phone: d.phone || '', password: '', department_id: d.department_id,
      qualification: d.qualification, specialization: d.specialization, experience_years: d.experience_years,
      consultation_fee: d.consultation_fee, slot_duration_minutes: d.slot_duration_minutes, bio: d.bio || '', photo_url: d.photo_url || '',
    });
    setSchedule(scheduleFromDoctor(d));
    setFormError('');
    setEditing(d);
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const setDay = (i, patch) => setSchedule(schedule.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));

  const save = async (e) => {
    e.preventDefault();
    setFormError('');
    const isNew = editing === 'new';
    if (!form.name.trim() || !form.email.trim() || !form.qualification.trim() || !form.specialization.trim() || !form.department_id) {
      setFormError('Please fill in name, email, department, qualification and specialization.'); return;
    }
    if (isNew && form.password.length < 6) { setFormError('Password must be at least 6 characters.'); return; }
    if (!isNew && form.password && form.password.length < 6) { setFormError('New password must be at least 6 characters.'); return; }
    const days = schedule.filter((s) => s.enabled);
    if (days.some((s) => !s.start_time || !s.end_time || s.end_time <= s.start_time)) {
      setFormError('For every working day, the end time must be after the start time.'); return;
    }
    const payload = { ...form, schedule: days.map(({ day_of_week, start_time, end_time }) => ({ day_of_week, start_time, end_time })) };
    if (!payload.password) delete payload.password;
    setSaving(true);
    try {
      const res = isNew ? await api.post('/admin/doctors', payload) : await api.put(`/admin/doctors/${editing.id}`, payload);
      setMessage(res.data.message);
      setEditing(null);
      load();
    } catch (err) {
      setFormError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmToggle = async () => {
    setBusy(true);
    setError('');
    try {
      let res;
      if (toggle.is_active) {
        res = await api.delete(`/admin/doctors/${toggle.id}`);
      } else {
        // re-activate: send the doctor's current details with is_active = true
        const { id, user_id, department_name, schedule: _s, is_active, ...fields } = toggle;
        res = await api.put(`/admin/doctors/${toggle.id}`, { ...fields, is_active: true });
      }
      setMessage(toggle.is_active ? res.data.message : 'Doctor activated again');
      setToggle(null);
      load();
    } catch (err) {
      setError(errMsg(err));
      setToggle(null);
    } finally {
      setBusy(false);
    }
  };

  const shown = (doctors || []).filter((d) => `${d.name} ${d.department_name} ${d.specialization}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h1 className="h3 mb-0">Manage doctors</h1>
        <button className="btn btn-primary" onClick={openNew} disabled={!departments.length}><i className="bi bi-plus-lg me-1"></i>Add doctor</button>
      </div>
      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-danger">{error}</div>}
      <input className="form-control mb-3" style={{ maxWidth: 360 }} placeholder="Search by name or department" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search doctors" />
      <div className="panel">
        {!doctors && <Loader />}
        {doctors && shown.length === 0 && <div className="text-center text-muted py-4">No doctors found.</div>}
        {doctors && shown.length > 0 && (
          <div className="table-responsive">
            <table className="table align-middle">
              <thead><tr><th>Doctor</th><th>Department</th><th>Experience</th><th>Fee</th><th>Status</th><th className="text-end">Actions</th></tr></thead>
              <tbody>
                {shown.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <div className="d-flex align-items-center gap-2">
                        <Avatar name={d.name} src={d.display_photo_url || d.photo_url} size={40} />
                        <div><div className="fw-semibold">{d.name}</div><div className="small text-muted">{d.email}</div></div>
                      </div>
                    </td>
                    <td>{d.department_name}</td>
                    <td>{d.experience_years} yrs</td>
                    <td>{money(d.consultation_fee)}</td>
                    <td>{d.is_active ? <span className="badge bg-success-subtle text-success-emphasis">Active</span> : <span className="badge bg-secondary-subtle text-secondary-emphasis">Inactive</span>}</td>
                    <td className="text-end text-nowrap">
                      <button className="btn btn-light btn-sm me-1" onClick={() => openEdit(d)}>Edit</button>
                      <button className={`btn btn-sm ${d.is_active ? 'btn-outline-danger' : 'btn-outline-success'}`} onClick={() => setToggle(d)}>
                        {d.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal show={Boolean(editing)} title={editing === 'new' ? 'Add doctor' : 'Edit doctor'} size="modal-lg" onClose={() => !saving && setEditing(null)}>
        <form onSubmit={save} noValidate>
          {formError && <div className="alert alert-danger" role="alert">{formError}</div>}
          <div className="row g-3">
            <div className="col-md-6"><label className="form-label" htmlFor="d-name">Full name</label><input id="d-name" className="form-control" placeholder="Dr. Full Name" value={form.name} onChange={set('name')} /></div>
            <div className="col-md-6"><label className="form-label" htmlFor="d-email">Email (login)</label><input id="d-email" type="email" className="form-control" value={form.email} onChange={set('email')} /></div>
            <div className="col-md-6"><label className="form-label" htmlFor="d-pass">{editing === 'new' ? 'Password' : 'New password (leave blank to keep)'}</label><input id="d-pass" type="password" className="form-control" autoComplete="new-password" value={form.password} onChange={set('password')} /></div>
            <div className="col-md-6"><label className="form-label" htmlFor="d-phone">Phone</label><input id="d-phone" className="form-control" value={form.phone} onChange={set('phone')} /></div>
            <div className="col-md-6">
              <label className="form-label" htmlFor="d-dept">Department</label>
              <select id="d-dept" className="form-select" value={form.department_id} onChange={set('department_id')}>
                <option value="">Select department</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}{d.is_active ? '' : ' (inactive)'}</option>)}
              </select>
            </div>
            <div className="col-md-6"><label className="form-label" htmlFor="d-spec">Specialization</label><input id="d-spec" className="form-control" value={form.specialization} onChange={set('specialization')} /></div>
            <div className="col-md-6"><label className="form-label" htmlFor="d-qual">Qualification</label><input id="d-qual" className="form-control" placeholder="MBBS, MD" value={form.qualification} onChange={set('qualification')} /></div>
            <div className="col-md-3 col-6"><label className="form-label" htmlFor="d-exp">Experience (years)</label><input id="d-exp" type="number" min="0" className="form-control" value={form.experience_years} onChange={set('experience_years')} /></div>
            <div className="col-md-3 col-6"><label className="form-label" htmlFor="d-fee">Fee (INR)</label><input id="d-fee" type="number" min="0" className="form-control" value={form.consultation_fee} onChange={set('consultation_fee')} /></div>
            <div className="col-md-6">
              <label className="form-label" htmlFor="d-slot">Appointment slot length</label>
              <select id="d-slot" className="form-select" value={form.slot_duration_minutes} onChange={set('slot_duration_minutes')}>
                {[10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}
              </select>
            </div>
            <div className="col-md-6"><label className="form-label" htmlFor="d-photo">Photo URL (optional)</label><input id="d-photo" className="form-control" placeholder="https://..." value={form.photo_url} onChange={set('photo_url')} /></div>
            <div className="col-12"><label className="form-label" htmlFor="d-bio">Short bio</label><textarea id="d-bio" rows="2" className="form-control" value={form.bio} onChange={set('bio')} /></div>
          </div>

          <h6 className="mt-4">Weekly working hours</h6>
          <div className="table-responsive">
            <table className="table table-sm align-middle mb-0">
              <tbody>
                {schedule.map((s, i) => (
                  <tr key={s.day_of_week}>
                    <td style={{ width: 150 }}>
                      <div className="form-check">
                        <input className="form-check-input" type="checkbox" id={`day-${i}`} checked={s.enabled} onChange={(e) => setDay(i, { enabled: e.target.checked })} />
                        <label className="form-check-label" htmlFor={`day-${i}`}>{DAY_NAMES[i]}</label>
                      </div>
                    </td>
                    <td><input type="time" className="form-control form-control-sm" disabled={!s.enabled} value={s.start_time} onChange={(e) => setDay(i, { start_time: e.target.value })} aria-label={`${DAY_NAMES[i]} start time`} /></td>
                    <td className="text-center">to</td>
                    <td><input type="time" className="form-control form-control-sm" disabled={!s.enabled} value={s.end_time} onChange={(e) => setDay(i, { end_time: e.target.value })} aria-label={`${DAY_NAMES[i]} end time`} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="d-flex justify-content-end gap-2 mt-4">
            <button type="button" className="btn btn-light" onClick={() => setEditing(null)} disabled={saving}>Cancel</button>
            <button className="btn btn-primary" disabled={saving}>{saving && <span className="spinner-border spinner-border-sm me-2"></span>}{editing === 'new' ? 'Add doctor' : 'Save changes'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmModal show={Boolean(toggle)} variant={toggle?.is_active ? 'danger' : 'success'} busy={busy}
        title={toggle?.is_active ? 'Deactivate this doctor?' : 'Activate this doctor?'}
        confirmText={toggle?.is_active ? 'Deactivate' : 'Activate'}
        message={toggle?.is_active
          ? `${toggle?.name} will disappear from the public website and can no longer log in or receive bookings. Their appointment history is kept.`
          : `${toggle?.name} will appear on the website again and can log in.`}
        onConfirm={confirmToggle} onCancel={() => setToggle(null)} />
    </>
  );
}

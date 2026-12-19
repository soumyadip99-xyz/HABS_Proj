import { useEffect, useState } from 'react';
import api, { errMsg } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import Loader from '../../components/Loader.jsx';
import ProfilePhotoUploader from '../../components/ProfilePhotoUploader.jsx';
import { todayISO } from '../../utils/format.js';

export default function PatientProfile() {
  const { updateUser } = useAuth();
  const [form, setForm] = useState(null);
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/patients/me')
      .then(({ data }) => {
        const p = data.patient;
        setForm({ ...p, phone: p.phone || '', gender: p.gender || '', blood_group: p.blood_group || '', address: p.address || '', date_of_birth: p.date_of_birth || '' });
      })
      .catch((e) => setStatus({ type: 'danger', text: errMsg(e) }));
  }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setStatus(null);
    if (form.name.trim().length < 2) { setStatus({ type: 'danger', text: 'Please enter your name' }); return; }
    setBusy(true);
    try {
      const { data } = await api.put('/patients/me', form);
      updateUser({ name: data.patient.name, phone: data.patient.phone });
      setStatus({ type: 'success', text: data.message });
    } catch (err) {
      setStatus({ type: 'danger', text: errMsg(err) });
    } finally {
      setBusy(false);
    }
  };

  if (!form) return status ? <div className={`alert alert-${status.type}`}>{status.text}</div> : <Loader />;

  return (
    <>
      <h1 className="h3 mb-3">My profile</h1>
      <div className="panel mb-3" style={{ maxWidth: 720 }}>
        <ProfilePhotoUploader name={form.name} currentUrl={form.photo_url} onChanged={(url) => setForm({ ...form, photo_url: url })} />
      </div>
      <form className="panel" style={{ maxWidth: 720 }} onSubmit={submit} noValidate>
        {status && <div className={`alert alert-${status.type}`} role="alert">{status.text}</div>}
        <div className="row g-3">
          <div className="col-md-6"><label className="form-label" htmlFor="p-name">Full name</label><input id="p-name" className="form-control" value={form.name} onChange={set('name')} /></div>
          <div className="col-md-6"><label className="form-label" htmlFor="p-email">Email (cannot be changed)</label><input id="p-email" className="form-control" value={form.email} disabled /></div>
          <div className="col-md-6"><label className="form-label" htmlFor="p-phone">Phone</label><input id="p-phone" className="form-control" value={form.phone} onChange={set('phone')} /></div>
          <div className="col-md-6"><label className="form-label" htmlFor="p-dob">Date of birth</label><input id="p-dob" type="date" max={todayISO()} className="form-control" value={form.date_of_birth} onChange={set('date_of_birth')} /></div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="p-gender">Gender</label>
            <select id="p-gender" className="form-select" value={form.gender} onChange={set('gender')}>
              <option value="">Prefer not to say</option><option>Male</option><option>Female</option><option>Other</option>
            </select>
          </div>
          <div className="col-md-6">
            <label className="form-label" htmlFor="p-blood">Blood group</label>
            <select id="p-blood" className="form-select" value={form.blood_group} onChange={set('blood_group')}>
              <option value="">Not known</option>
              {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => <option key={b}>{b}</option>)}
            </select>
          </div>
          <div className="col-12"><label className="form-label" htmlFor="p-address">Address</label><textarea id="p-address" rows="2" className="form-control" value={form.address} onChange={set('address')} /></div>
        </div>
        <button className="btn btn-primary mt-4" disabled={busy}>{busy && <span className="spinner-border spinner-border-sm me-2"></span>}Save changes</button>
      </form>
    </>
  );
}

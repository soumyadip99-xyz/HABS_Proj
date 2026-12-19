import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errMsg } from '../../services/api.js';
import Loader from '../../components/Loader.jsx';
import { ageFrom, formatDate, formatTime } from '../../utils/format.js';

const blankItem = () => ({ medicine_name: '', dosage: '', frequency: '', duration: '', instructions: '' });
const HISTORY = [
  ['allergies', 'Allergies'], ['chronic_conditions', 'Long-term conditions'], ['past_surgeries', 'Past surgeries'],
  ['current_medications', 'Current medicines'], ['notes', 'Notes'],
];

// Doctor screen: read the patient's history, then write (or edit) the prescription for this visit.
export default function PrescriptionForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [rec, setRec] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState('');

  useEffect(() => {
    api.get(`/medical/appointments/${id}`)
      .then(({ data }) => {
        setRec(data);
        const rx = data.prescription;
        setForm(rx
          ? { diagnosis: rx.diagnosis, advice: rx.advice || '', follow_up_date: rx.follow_up_date ? String(rx.follow_up_date).slice(0, 10) : '', items: rx.items.map((i) => ({ ...i, instructions: i.instructions || '' })) }
          : { diagnosis: '', advice: '', follow_up_date: '', items: [blankItem()] });
      })
      .catch((e) => setError(errMsg(e)));
  }, [id]);

  if (error) return <><Link to="/doctor/appointments" className="btn btn-light btn-sm mb-3">Back</Link><div className="alert alert-danger">{error}</div></>;
  if (!rec || !form) return <Loader />;

  const { appointment: a, history, prescription } = rec;
  const locked = Boolean(prescription && !prescription.editable);
  const setItem = (i, key, value) => setForm({ ...form, items: form.items.map((it, n) => (n === i ? { ...it, [key]: value } : it)) });
  const age = ageFrom(a.date_of_birth);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSaved('');
    try {
      const payload = { ...form, follow_up_date: form.follow_up_date || null };
      const { data } = await api.put(`/medical/appointments/${id}/prescription`, payload);
      setRec({ ...rec, prescription: data.prescription });
      setSaved(data.message);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(errMsg(err));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h1 className="h3 mb-0">Prescription</h1>
        <button className="btn btn-light btn-sm" onClick={() => navigate('/doctor/appointments')}><i className="bi bi-arrow-left me-1"></i>Back to appointments</button>
      </div>
      {saved && <div className="alert alert-success" role="status">{saved}</div>}
      {error && <div className="alert alert-danger" role="alert">{error}</div>}

      <div className="panel mb-3">
        <div className="row g-3">
          <div className="col-md-4"><div className="text-muted small">Patient</div><div className="fw-semibold">{a.patient_name}</div>
            <div className="small">{[age != null && `${age} yrs`, a.gender, a.blood_group && `Blood group ${a.blood_group}`].filter(Boolean).join(' · ') || '-'}</div></div>
          <div className="col-md-4"><div className="text-muted small">Visit</div>{formatDate(a.appointment_date)}, {formatTime(a.appointment_time)} ({a.status})</div>
          <div className="col-md-4"><div className="text-muted small">Reason for visit</div>{a.reason || '-'}</div>
        </div>
      </div>

      <div className="panel mb-3">
        <h5 className="mb-3"><i className="bi bi-heart-pulse me-2"></i>Patient's medical history</h5>
        {!history && <div className="text-muted">The patient has not filled in a medical history yet.</div>}
        {history && (
          <div className="row g-3">
            {HISTORY.map(([k, label]) => (
              <div className="col-md-6" key={k}>
                <div className="text-muted small">{label}</div>
                <div style={{ whiteSpace: 'pre-wrap' }} className={k === 'allergies' && history[k] ? 'fw-semibold text-danger' : ''}>{history[k] || '-'}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <form className="panel" onSubmit={submit}>
        <h5 className="mb-1">{prescription ? 'Prescription' : 'Write prescription'}</h5>
        {prescription && !locked && <p className="small text-muted">You can edit this for {rec.editHours} hours after writing it. After that it is locked.</p>}
        {locked && <div className="alert alert-warning py-2">This prescription is locked and can no longer be edited (it was written more than {rec.editHours} hours ago).</div>}

        <fieldset disabled={locked || busy}>
          <div className="mb-3">
            <label className="form-label fw-semibold" htmlFor="rx-diag">Diagnosis *</label>
            <textarea id="rx-diag" className="form-control" rows="2" maxLength={500} required value={form.diagnosis} onChange={(e) => setForm({ ...form, diagnosis: e.target.value })} />
          </div>

          <div className="fw-semibold mb-2">Medicines *</div>
          {form.items.map((it, i) => (
            <div className="rx-item" key={i}>
              <div className="row g-2">
                <div className="col-md-4"><input className="form-control" placeholder="Medicine name *" aria-label={`Medicine ${i + 1} name`} maxLength={120} required value={it.medicine_name} onChange={(e) => setItem(i, 'medicine_name', e.target.value)} /></div>
                <div className="col-6 col-md-2"><input className="form-control" placeholder="Dosage * (500 mg)" aria-label={`Medicine ${i + 1} dosage`} maxLength={60} required value={it.dosage} onChange={(e) => setItem(i, 'dosage', e.target.value)} /></div>
                <div className="col-6 col-md-3"><input className="form-control" placeholder="How often * (2 times a day)" aria-label={`Medicine ${i + 1} how often`} maxLength={60} required value={it.frequency} onChange={(e) => setItem(i, 'frequency', e.target.value)} /></div>
                <div className="col-6 col-md-3"><input className="form-control" placeholder="Duration * (5 days)" aria-label={`Medicine ${i + 1} duration`} maxLength={60} required value={it.duration} onChange={(e) => setItem(i, 'duration', e.target.value)} /></div>
                <div className="col-12 col-md-9"><input className="form-control" placeholder="Instructions (after food, ...)" aria-label={`Medicine ${i + 1} instructions`} maxLength={200} value={it.instructions} onChange={(e) => setItem(i, 'instructions', e.target.value)} /></div>
                <div className="col-12 col-md-3 text-md-end">
                  {form.items.length > 1 && <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => setForm({ ...form, items: form.items.filter((_, n) => n !== i) })}><i className="bi bi-trash me-1"></i>Remove</button>}
                </div>
              </div>
            </div>
          ))}
          {form.items.length < 15 && <button type="button" className="btn btn-outline-primary btn-sm mb-3" onClick={() => setForm({ ...form, items: [...form.items, blankItem()] })}><i className="bi bi-plus-lg me-1"></i>Add another medicine</button>}

          <div className="mb-3">
            <label className="form-label fw-semibold" htmlFor="rx-advice">Advice for the patient</label>
            <textarea id="rx-advice" className="form-control" rows="2" maxLength={1000} value={form.advice} onChange={(e) => setForm({ ...form, advice: e.target.value })} />
          </div>
          <div className="mb-3" style={{ maxWidth: 240 }}>
            <label className="form-label fw-semibold" htmlFor="rx-follow">Follow-up date (optional)</label>
            <input id="rx-follow" type="date" className="form-control" min={String(a.appointment_date).slice(0, 10)} value={form.follow_up_date} onChange={(e) => setForm({ ...form, follow_up_date: e.target.value })} />
          </div>
        </fieldset>
        {!locked && <button className="btn btn-primary" disabled={busy}>{busy && <span className="spinner-border spinner-border-sm me-2"></span>}{prescription ? 'Save changes' : 'Save and share with patient'}</button>}
      </form>
    </>
  );
}

import { useEffect, useState } from 'react';
import api, { errMsg } from '../../services/api.js';
import Loader from '../../components/Loader.jsx';

const FIELDS = [
  ['allergies', 'Allergies', 'For example: penicillin, peanuts, dust'],
  ['chronic_conditions', 'Long-term conditions', 'For example: diabetes, asthma, high blood pressure'],
  ['past_surgeries', 'Past surgeries', 'What and roughly when'],
  ['current_medications', 'Medicines you take now', 'Name and dose'],
  ['notes', 'Other notes for your doctor', 'Anything else that is important'],
];
const MAX = 1000;

export default function MedicalHistory() {
  const [form, setForm] = useState(null);
  const [updated, setUpdated] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    api.get('/medical/history/me')
      .then(({ data }) => {
        setForm(Object.fromEntries(FIELDS.map(([k]) => [k, data.history[k] || ''])));
        setUpdated(data.history.updated_at);
      })
      .catch((e) => { setMsg({ type: 'danger', text: errMsg(e) }); setForm({}); });
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const { data } = await api.put('/medical/history/me', form);
      setUpdated(data.history.updated_at);
      setMsg({ type: 'success', text: data.message });
    } catch (err) {
      setMsg({ type: 'danger', text: errMsg(err) });
    } finally {
      setBusy(false);
    }
  };

  if (!form) return <Loader />;
  return (
    <>
      <h1 className="h3 mb-1">My medical history</h1>
      <p className="text-muted">Only you and the doctors you have a confirmed or completed appointment with can see this. Keep it up to date before each visit.</p>
      {msg && <div className={`alert alert-${msg.type}`} role="alert">{msg.text}</div>}
      <form className="panel" style={{ maxWidth: 720 }} onSubmit={save}>
        {FIELDS.map(([key, label, hint]) => (
          <div className="mb-3" key={key}>
            <label className="form-label fw-semibold" htmlFor={`mh-${key}`}>{label}</label>
            <textarea id={`mh-${key}`} className="form-control" rows="2" maxLength={MAX} placeholder={hint}
              value={form[key] || ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
            <div className="form-text text-end">{(form[key] || '').length}/{MAX}</div>
          </div>
        ))}
        <button className="btn btn-primary" disabled={busy}>{busy && <span className="spinner-border spinner-border-sm me-2"></span>}Save medical history</button>
        {updated && <span className="small text-muted ms-3">Last saved {updated}</span>}
      </form>
    </>
  );
}

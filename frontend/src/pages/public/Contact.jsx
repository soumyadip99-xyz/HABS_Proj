import { useState } from 'react';
import api, { errMsg } from '../../services/api.js';
import { HOSPITAL } from '../../config/hospital.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Contact() {
  const [form, setForm] = useState({ name: '', email: '', message: '' });
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState(null); // { type, text }
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const validate = () => {
    const e = {};
    if (form.name.trim().length < 2) e.name = 'Please enter your name';
    if (!EMAIL_RE.test(form.email)) e.email = 'Please enter a valid email address';
    if (form.message.trim().length < 10) e.message = 'Message must be at least 10 characters';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    setStatus(null);
    if (!validate()) return;
    setBusy(true);
    try {
      const { data } = await api.post('/contact', form);
      setStatus({ type: 'success', text: data.message });
      setForm({ name: '', email: '', message: '' });
    } catch (err) {
      setStatus({ type: 'danger', text: errMsg(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div className="container">
          <h1 className="mb-1">Contact us</h1>
          <p className="section-lead mb-0">Questions about appointments, reports or services? Write to us.</p>
        </div>
      </div>
      <section className="section">
        <div className="container">
          <div className="row g-4">
            <div className="col-lg-5">
              <div className="info-card mb-3">
                <div className="mb-3"><i className="bi bi-geo-alt text-primary me-2"></i>{HOSPITAL.address}</div>
                <div className="mb-3"><i className="bi bi-telephone text-primary me-2"></i>{HOSPITAL.phone}</div>
                <div className="mb-3"><i className="bi bi-exclamation-triangle text-primary me-2"></i>Emergency: {HOSPITAL.emergency}</div>
                <div><i className="bi bi-envelope text-primary me-2"></i>{HOSPITAL.email}</div>
              </div>
              <div className="info-card">
                <h5 className="mb-3">Working hours</h5>
                {HOSPITAL.hours.map(([day, time]) => (
                  <div className="d-flex justify-content-between border-bottom py-2 small" key={day}><span>{day}</span><span className="fw-semibold">{time}</span></div>
                ))}
              </div>
            </div>
            <div className="col-lg-7">
              <form className="info-card" onSubmit={submit} noValidate>
                <h5 className="mb-3">Send us a message</h5>
                {status && <div className={`alert alert-${status.type}`} role="alert">{status.text}</div>}
                <div className="mb-3">
                  <label className="form-label" htmlFor="c-name">Your name</label>
                  <input id="c-name" className={`form-control ${errors.name ? 'is-invalid' : ''}`} value={form.name} onChange={set('name')} />
                  <div className="invalid-feedback">{errors.name}</div>
                </div>
                <div className="mb-3">
                  <label className="form-label" htmlFor="c-email">Email address</label>
                  <input id="c-email" type="email" className={`form-control ${errors.email ? 'is-invalid' : ''}`} value={form.email} onChange={set('email')} />
                  <div className="invalid-feedback">{errors.email}</div>
                </div>
                <div className="mb-3">
                  <label className="form-label" htmlFor="c-message">Message</label>
                  <textarea id="c-message" rows="5" className={`form-control ${errors.message ? 'is-invalid' : ''}`} value={form.message} onChange={set('message')}></textarea>
                  <div className="invalid-feedback">{errors.message}</div>
                </div>
                <button className="btn btn-primary" disabled={busy}>
                  {busy && <span className="spinner-border spinner-border-sm me-2"></span>}Send message
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

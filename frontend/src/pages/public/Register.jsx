import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, homeFor } from '../../context/AuthContext.jsx';
import { errMsg } from '../../services/api.js';
import { todayISO } from '../../utils/format.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const from = useLocation().state?.from;
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '', gender: '', date_of_birth: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user && !busy) return <Navigate to={homeFor(user.role)} replace />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const validate = () => {
    const e = {};
    if (form.name.trim().length < 2) e.name = 'Please enter your full name';
    if (!EMAIL_RE.test(form.email)) e.email = 'Please enter a valid email address';
    if (form.phone && !/^[0-9+\-\s]{7,15}$/.test(form.phone)) e.phone = 'Phone must have 7 to 15 digits';
    if (form.password.length < 8 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) e.password = 'Use at least 8 characters with a letter and a number';
    if (form.confirm !== form.password) e.confirm = 'Passwords do not match';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    setError('');
    if (!validate()) return;
    setBusy(true);
    try {
      const { confirm, ...payload } = form;
      const data = await register(payload);
      // The account is created but NOT logged in. Next step: enter the code sent by email.
      navigate('/verify-email', {
        replace: true,
        state: { email: data.email, from, info: data.message, expiresInSeconds: data.expiresInSeconds, resendCooldownSeconds: data.resendCooldownSeconds, justSent: true },
      });
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  const field = (key, label, props = {}) => (
    <div className="mb-3">
      <label className="form-label" htmlFor={`r-${key}`}>{label}</label>
      <input id={`r-${key}`} className={`form-control ${errors[key] ? 'is-invalid' : ''}`} value={form[key]} onChange={set(key)} {...props} />
      <div className="invalid-feedback">{errors[key]}</div>
    </div>
  );

  return (
    <div className="container">
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1 className="h3 mb-1">Create your patient account</h1>
        <p className="text-muted">Register once to book and track your appointments.</p>
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        {field('name', 'Full name', { autoComplete: 'name' })}
        {field('email', 'Email address', { type: 'email', autoComplete: 'email' })}
        {field('phone', 'Phone number (optional)', { type: 'tel' })}
        <div className="row">
          <div className="col-6 mb-3">
            <label className="form-label" htmlFor="r-gender">Gender</label>
            <select id="r-gender" className="form-select" value={form.gender} onChange={set('gender')}>
              <option value="">Prefer not to say</option><option>Male</option><option>Female</option><option>Other</option>
            </select>
          </div>
          <div className="col-6 mb-3">
            <label className="form-label" htmlFor="r-dob">Date of birth</label>
            <input id="r-dob" type="date" max={todayISO()} className="form-control" value={form.date_of_birth} onChange={set('date_of_birth')} />
          </div>
        </div>
        {field('password', 'Password', { type: 'password', autoComplete: 'new-password' })}
        {field('confirm', 'Confirm password', { type: 'password', autoComplete: 'new-password' })}
        <button className="btn btn-primary w-100" disabled={busy}>
          {busy && <span className="spinner-border spinner-border-sm me-2"></span>}Create account
        </button>
        <p className="text-center small mt-3 mb-0">Already registered? <Link to="/login" state={{ from }}>Log in</Link></p>
      </form>
    </div>
  );
}

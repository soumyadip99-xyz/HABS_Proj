import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, homeFor } from '../../context/AuthContext.jsx';
import { errMsg } from '../../services/api.js';

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from; // set when a visitor tried to open a protected page
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user && !busy) return <Navigate to={homeFor(user.role)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.email.trim() || !form.password) { setError('Please enter your email and password'); return; }
    setBusy(true);
    try {
      const u = await login(form.email.trim(), form.password);
      // Patients go back to where they were heading (e.g. the booking page); others to their own dashboard.
      if (u.role === 'patient' && from) navigate(`${from.pathname}${from.search || ''}`, { replace: true });
      else navigate(homeFor(u.role), { replace: true });
    } catch (err) {
      if (err.response?.data?.code === 'EMAIL_NOT_VERIFIED') {
        navigate('/verify-email', {
          state: { email: form.email.trim().toLowerCase(), from, info: 'Please verify your email address to continue. If your code has expired, request a new one.' },
        });
        return;
      }
      setError(errMsg(err));
      setBusy(false);
    }
  };

  return (
    <div className="container">
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1 className="h3 mb-1">Welcome back</h1>
        <p className="text-muted">
          {from ? 'Please log in to continue with your booking.' : 'Log in to book and manage your appointments.'}
        </p>
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        <div className="mb-3">
          <label className="form-label" htmlFor="l-email">Email address</label>
          <input id="l-email" type="email" className="form-control" autoComplete="username" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </div>
        <div className="mb-4">
          <label className="form-label" htmlFor="l-pass">Password</label>
          <input id="l-pass" type="password" className="form-control" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </div>
        <button className="btn btn-primary w-100" disabled={busy}>
          {busy && <span className="spinner-border spinner-border-sm me-2"></span>}Log in
        </button>
        <p className="text-center small mt-3 mb-0">
          New patient? <Link to="/register" state={{ from }}>Create an account</Link>
        </p>
      </form>
    </div>
  );
}

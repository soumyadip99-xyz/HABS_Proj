import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, homeFor } from '../../context/AuthContext.jsx';
import { errMsg } from '../../services/api.js';

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function VerifyEmail() {
  const { user, verifyEmail, resendOtp } = useAuth();
  const navigate = useNavigate();
  const st = useLocation().state || {};
  const from = st.from;

  const [email, setEmail] = useState(st.email || '');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState(st.info ? { type: st.justSent ? 'success' : 'info', text: st.info } : null);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  // Countdowns only run when the server told us the timings (right after registering / resending).
  const [cooldown, setCooldown] = useState(st.justSent ? st.resendCooldownSeconds || 60 : 0);
  const [expiresIn, setExpiresIn] = useState(st.justSent ? st.expiresInSeconds || 300 : null);

  useEffect(() => {
    const t = setInterval(() => {
      setCooldown((c) => (c > 0 ? c - 1 : 0));
      setExpiresIn((e) => (e === null ? null : e > 0 ? e - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  if (user && !busy) return <Navigate to={homeFor(user.role)} replace />;

  const submit = async (ev) => {
    ev.preventDefault();
    setMessage(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setMessage({ type: 'danger', text: 'Please enter the email address you registered with' }); return; }
    if (!/^\d{6}$/.test(code)) { setMessage({ type: 'danger', text: 'Please enter the 6-digit code' }); return; }
    setBusy(true);
    try {
      await verifyEmail(email.trim().toLowerCase(), code);
      navigate(from ? `${from.pathname}${from.search || ''}` : '/patient', { replace: true });
    } catch (err) {
      setMessage({ type: 'danger', text: errMsg(err) });
      setBusy(false);
    }
  };

  const resend = async () => {
    setMessage(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setMessage({ type: 'danger', text: 'Please enter your email address first' }); return; }
    setResending(true);
    try {
      const data = await resendOtp(email.trim().toLowerCase());
      setMessage({ type: data.emailSent ? 'success' : 'warning', text: data.message });
      setCode('');
      if (data.emailSent) { setCooldown(data.resendCooldownSeconds || 60); setExpiresIn(data.expiresInSeconds || 300); }
    } catch (err) {
      setMessage({ type: 'danger', text: errMsg(err) });
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="container">
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1 className="h3 mb-1">Verify your email</h1>
        <p className="text-muted">Enter the 6-digit code we sent to <strong>{email || 'your email address'}</strong>. Check your spam folder if you cannot find it.</p>
        {message && <div className={`alert alert-${message.type}`} role="alert">{message.text}</div>}
        {!st.email && (
          <div className="mb-3">
            <label className="form-label" htmlFor="v-email">Email address</label>
            <input id="v-email" type="email" className="form-control" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </div>
        )}
        <div className="mb-2">
          <label className="form-label" htmlFor="v-code">Verification code</label>
          <input
            id="v-code" className="form-control otp-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
            placeholder="······" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} autoFocus
          />
        </div>
        <div className="small mb-3 text-muted" aria-live="polite">
          {expiresIn === null ? 'Codes expire 5 minutes after they are sent.' : expiresIn > 0 ? `This code expires in ${mmss(expiresIn)}.` : 'This code has expired. Please request a new one.'}
        </div>
        <button className="btn btn-primary w-100" disabled={busy || code.length !== 6}>
          {busy && <span className="spinner-border spinner-border-sm me-2"></span>}Verify and continue
        </button>
        <div className="text-center small mt-3">
          Did not get a code?{' '}
          <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={resend} disabled={resending || cooldown > 0}>
            {cooldown > 0 ? `Resend in ${cooldown}s` : resending ? 'Sending...' : 'Resend code'}
          </button>
        </div>
        <p className="text-center small mt-2 mb-0"><Link to="/login">Back to login</Link></p>
      </form>
    </div>
  );
}

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validators');
const { photoUrl } = require('../utils/photoUrl');
const otp = require('../services/otpService');
const { sendOtpEmail } = require('../services/mailService');
const realtime = require('../services/realtime');

const publicUser = (u) => ({
  id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone, photo_url: photoUrl(u.profile_photo),
});

// "tv" (token version) lets logout invalidate tokens on the server side.
const signToken = (user) =>
  jwt.sign({ id: user.id, role: user.role, tv: user.token_version || 0 }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });

// Creates a fresh code and emails it. Never throws for delivery problems: the account is already
// saved, so the user can press "Resend". Returns whether the email was really sent.
async function sendCode(user) {
  const code = await otp.issueOtp(user.id); // may throw 429 (cooldown / hourly cap)
  try {
    const r = await sendOtpEmail({ to: user.email, name: user.name, otp: code, minutes: otp.TTL_MIN });
    return { emailSent: !r.devConsole, devConsole: Boolean(r.devConsole) };
  } catch (err) {
    console.error('[mail] could not send verification email:', err.message);
    await otp.markSendFailed(user.id);
    return { emailSent: false, devConsole: false };
  }
}

const otpInfo = { expiresInSeconds: otp.TTL_MIN * 60, resendCooldownSeconds: otp.COOLDOWN_SEC };

// POST /api/auth/register  (patients only - doctors are created by the admin)
// Creates an UNVERIFIED account and emails a 6-digit code. No login token is issued until the code is verified.
exports.register = asyncHandler(async (req, res) => {
  const body = req.body || {};
  v.requireFields(body, ['name', 'email', 'password']);
  const name = v.clean(body.name);
  const email = v.clean(body.email).toLowerCase();
  const phone = v.clean(body.phone) || null;
  v.validateName(name);
  v.validateEmail(email);
  v.validatePassword(body.password);
  v.validatePhone(phone);

  const gender = ['Male', 'Female', 'Other'].includes(body.gender) ? body.gender : null;
  const dob = body.date_of_birth && v.isValidDate(body.date_of_birth) ? body.date_of_birth : null;

  const [existing] = await db.query('SELECT id, role, is_email_verified FROM users WHERE email = ?', [email]);
  const hash = await bcrypt.hash(body.password, 10);
  let user;

  if (existing.length) {
    const e = existing[0];
    // A verified account (or any doctor/admin) owns this email. An abandoned, never-verified
    // registration may be started again, which replaces its details.
    if (e.role !== 'patient' || e.is_email_verified) throw new ApiError(409, 'An account with this email already exists');
    user = { id: e.id, name, email };
    const result = await sendCode(user); // enforces cooldown BEFORE any change is saved
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query('UPDATE users SET name = ?, phone = ?, password_hash = ? WHERE id = ?', [name, phone, hash, e.id]);
      await conn.query('UPDATE patients SET date_of_birth = ?, gender = ? WHERE user_id = ?', [dob, gender, e.id]);
      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
    return res.status(201).json({ message: registerMessage(result), needsVerification: true, email, ...result, ...otpInfo });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [u] = await conn.query(
      'INSERT INTO users (name, email, password_hash, role, phone, is_email_verified) VALUES (?, ?, ?, ?, ?, 0)',
      [name, email, hash, 'patient', phone]
    );
    await conn.query('INSERT INTO patients (user_id, date_of_birth, gender) VALUES (?, ?, ?)', [u.insertId, dob, gender]);
    await conn.commit();
    user = { id: u.insertId, name, email };
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') throw new ApiError(409, 'An account with this email already exists');
    throw err;
  } finally {
    conn.release();
  }
  const result = await sendCode(user);
  res.status(201).json({ message: registerMessage(result), needsVerification: true, email, ...result, ...otpInfo });
});

function registerMessage({ emailSent, devConsole }) {
  if (emailSent) return 'Account created. We sent a 6-digit code to your email address';
  if (devConsole) return 'Account created. (Development mode: the code was printed in the server console)';
  return 'Account created, but we could not send the verification email. Please press "Resend code"';
}

// POST /api/auth/verify-email  { email, otp }
exports.verifyEmail = asyncHandler(async (req, res) => {
  const b = req.body || {};
  v.requireFields(b, ['email', 'otp']);
  const email = v.clean(b.email).toLowerCase();
  const code = String(b.otp).trim();
  if (!/^\d{6}$/.test(code)) throw new ApiError(400, 'Please enter the 6-digit code');

  const [rows] = await db.query("SELECT * FROM users WHERE email = ? AND role = 'patient'", [email]);
  if (!rows.length) throw new ApiError(400, 'Incorrect or expired code', 'OTP_INVALID');
  const user = rows[0];
  if (!user.is_active) throw new ApiError(403, 'This account has been deactivated. Please contact the hospital');
  if (user.is_email_verified) throw new ApiError(400, 'This email is already verified. Please log in', 'ALREADY_VERIFIED');

  await otp.verifyOtp(user.id, code);
  await db.query('UPDATE users SET is_email_verified = 1 WHERE id = ?', [user.id]);
  user.is_email_verified = 1;
  res.json({ message: 'Email verified successfully', token: signToken(user), user: publicUser(user) });
});

// POST /api/auth/resend-otp  { email }
// The answer is the same whether or not the email exists, so it cannot be used to discover accounts.
exports.resendOtp = asyncHandler(async (req, res) => {
  const b = req.body || {};
  v.requireFields(b, ['email']);
  const email = v.clean(b.email).toLowerCase();
  const [rows] = await db.query(
    "SELECT id, name, email FROM users WHERE email = ? AND role = 'patient' AND is_email_verified = 0 AND is_active = 1",
    [email]
  );
  let result = { emailSent: true };
  if (rows.length) result = await sendCode(rows[0]);
  res.json({
    message: result.devConsole
      ? 'Development mode: the new code was printed in the server console'
      : result.emailSent
        ? 'If this email is waiting for verification, a new code has been sent'
        : 'We could not send the email right now. Please try again in a moment',
    emailSent: result.emailSent, ...otpInfo,
  });
});

// POST /api/auth/login
exports.login = asyncHandler(async (req, res) => {
  const body = req.body || {};
  v.requireFields(body, ['email', 'password']);
  const email = v.clean(body.email).toLowerCase();

  const [rows] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
  const user = rows[0];
  const ok = user && (await bcrypt.compare(String(body.password), user.password_hash));
  if (!ok) throw new ApiError(401, 'Invalid email or password');
  if (!user.is_active) throw new ApiError(403, 'This account has been deactivated. Please contact the hospital');
  if (user.role === 'patient' && !user.is_email_verified) {
    throw new ApiError(403, 'Please verify your email address to continue', 'EMAIL_NOT_VERIFIED');
  }
  res.json({ message: 'Login successful', token: signToken(user), user: publicUser(user) });
});

// POST /api/auth/logout - ends ALL sessions of this account (every token issued so far stops working)
exports.logout = asyncHandler(async (req, res) => {
  await db.query('UPDATE users SET token_version = token_version + 1 WHERE id = ?', [req.user.id]);
  realtime.disconnectUser(req.user.id); // close this user's live connections too
  res.json({ message: 'Logged out' });
});

// GET /api/auth/me
exports.me = asyncHandler(async (req, res) => {
  res.json({ user: publicUser(req.user) });
});

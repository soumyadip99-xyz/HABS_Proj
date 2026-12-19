process.env.JWT_SECRET = 'x'.repeat(48);
process.env.SMTP_HOST = 'smtp.test'; process.env.SMTP_USER = 'u@test'; process.env.SMTP_PASS = 'p';
const { P, fakeDb, stubs, req, call, check, done } = require('./harness.js');

const sent = []; let mailFails = false;
stubs.nodemailer = { createTransport: () => ({ sendMail: async (m) => { if (mailFails) throw new Error('SMTP down'); sent.push(m); } }) };
stubs['socket.io'] = { Server: class {} };
stubs.jsonwebtoken = { sign: (p) => 'T' + Buffer.from(JSON.stringify(p)).toString('base64'), verify: (t) => { if (!/^T/.test(t)) throw new Error('bad'); return JSON.parse(Buffer.from(t.slice(1), 'base64').toString()); } };
stubs.bcryptjs = { hash: async (p) => 'H:' + p, compare: async (p, h) => h === 'H:' + p };

// ---------- in-memory tables + virtual clock (seconds) emulating the SQL the code uses ----------
let now = 1000;
const users = []; const patients = []; let otps = [];
const rowOf = (id) => users.find((u) => u.id === id);
fakeDb.handler = (s, p) => {
  s = s.replace(/\s+/g, ' ').trim();
  let m;
  if (/^SELECT id, role, is_email_verified FROM users WHERE email = \?/.test(s)) return users.filter((u) => u.email === p[0]).map(({ id, role, is_email_verified }) => ({ id, role, is_email_verified }));
  if (/^INSERT INTO users/.test(s)) { const id = users.length + 1; users.push({ id, name: p[0], email: p[1], password_hash: p[2], role: p[3], phone: p[4], profile_photo: null, is_active: 1, is_email_verified: 0, token_version: 0 }); return { insertId: id }; }
  if (/^INSERT INTO patients/.test(s)) { patients.push({ user_id: p[0], date_of_birth: p[1], gender: p[2] }); return { insertId: patients.length }; }
  if (/^UPDATE users SET name = \?, phone = \?, password_hash = \? WHERE id = \?/.test(s)) { Object.assign(rowOf(p[3]), { name: p[0], phone: p[1], password_hash: p[2] }); return { affectedRows: 1 }; }
  if (/^UPDATE patients SET date_of_birth/.test(s)) return { affectedRows: 1 };
  if (/^SELECT \* FROM users WHERE email = \? AND role = 'patient'/.test(s)) return users.filter((u) => u.email === p[0] && u.role === 'patient');
  if (/^SELECT \* FROM users WHERE email = \?/.test(s)) return users.filter((u) => u.email === p[0]);
  if (/^UPDATE users SET is_email_verified = 1 WHERE id = \?/.test(s)) { rowOf(p[0]).is_email_verified = 1; return { affectedRows: 1 }; }
  if (/^SELECT id, name, email FROM users WHERE email = \? AND role = 'patient' AND is_email_verified = 0 AND is_active = 1/.test(s)) return users.filter((u) => u.email === p[0] && u.role === 'patient' && !u.is_email_verified && u.is_active).map(({ id, name, email }) => ({ id, name, email }));
  if (/^UPDATE users SET token_version = token_version \+ 1 WHERE id = \?/.test(s)) { rowOf(p[0]).token_version += 1; return { affectedRows: 1 }; }
  if (/^SELECT id, name, email, role, phone, profile_photo, is_active, is_email_verified, token_version FROM users WHERE id = \?/.test(s)) return users.filter((u) => u.id === p[0]).map((u) => ({ ...u }));
  if (/^SELECT id FROM patients WHERE user_id = \?/.test(s)) return patients.filter((x) => x.user_id === p[0]).map(() => ({ id: 1 }));
  if (/^SELECT id FROM doctors WHERE user_id = \?/.test(s)) return [{ id: 1 }];
  // ---- email_otps
  if (/^SELECT TIMESTAMPDIFF\(SECOND, last_sent_at, NOW\(\)\) AS since/.test(s)) return otps.filter((o) => o.user_id === p[0]).map((o) => ({ since: now - o.last_sent, window_min: Math.floor((now - o.window_start) / 60), send_count: o.send_count }));
  if (/^UPDATE email_otps SET otp_hash = \?, expires_at = DATE_ADD/.test(s)) { const o = otps.find((x) => x.user_id === p[3]); Object.assign(o, { otp_hash: p[0], expires: now + p[1] * 60, attempts: 0, last_sent: now, send_count: p[2] }); if (/window_start = NOW\(\)/.test(s)) o.window_start = now; return { affectedRows: 1 }; }
  if (/^INSERT INTO email_otps/.test(s)) { otps.push({ user_id: p[0], otp_hash: p[1], expires: now + p[2] * 60, attempts: 0, last_sent: now, send_count: 1, window_start: now }); return { insertId: 1 }; }
  if (/^UPDATE email_otps SET last_sent_at = DATE_SUB/.test(s)) { otps.filter((o) => o.user_id === p[0]).forEach((o) => { o.last_sent = now - 86400; }); return { affectedRows: 1 }; }
  if (/^UPDATE email_otps SET attempts = attempts \+ 1/.test(s)) { const o = otps.find((x) => x.user_id === p[0] && x.attempts < p[1] && x.expires > now); if (o) o.attempts += 1; return { affectedRows: o ? 1 : 0 }; }
  if (/^SELECT expires_at <= NOW\(\) AS expired/.test(s)) return otps.filter((o) => o.user_id === p[0]).map((o) => ({ expired: o.expires <= now ? 1 : 0 }));
  if (/^SELECT otp_hash, attempts FROM email_otps/.test(s)) return otps.filter((o) => o.user_id === p[0]).map(({ otp_hash, attempts }) => ({ otp_hash, attempts }));
  if (/^DELETE FROM email_otps/.test(s)) { otps = otps.filter((o) => o.user_id !== p[0]); return { affectedRows: 1 }; }
  throw new Error('UNMOCKED: ' + s.slice(0, 110));
};

const ac = require(P + 'controllers/authController.js');
const { authenticate } = require(P + 'middleware/auth.js');
const { errorHandler } = require(P + 'middleware/errorHandler.js');
const code = () => { const m = /(\d{6}) is your/.exec(sent[sent.length - 1].subject); return m && m[1]; };
const reg = (over = {}) => call(ac.register, req({ body: { name: 'Rahul Sharma', email: 'Rahul@Example.com', password: 'Passw0rd1', phone: '9876543210', gender: 'Male', date_of_birth: '1995-04-12', ...over } }));
const verify = (otp, email = 'rahul@example.com') => call(ac.verifyEmail, req({ body: { email, otp } }));
const resend = (email = 'rahul@example.com') => call(ac.resendOtp, req({ body: { email } }));
const login = (email, password) => call(ac.login, req({ body: { email, password } }));

(async () => {
  // ---------------------------------------------------------- registration
  let r = await reg({ password: 'short' }); check('register: weak password -> 400', r.status === 400);
  r = await reg({ password: 'allletters' }); check('register: password without a digit -> 400', r.status === 400);
  r = await reg({ email: 'not-an-email' }); check('register: bad email -> 400', r.status === 400);
  r = await reg({ name: '' }); check('register: empty name -> 400', r.status === 400);
  check('register: nothing was saved for the invalid attempts', users.length === 0 && sent.length === 0);

  r = await reg();
  check('register: 201, needsVerification, NO token, email lower-cased', r.status === 201 && r.body.needsVerification === true && !r.body.token && r.body.email === 'rahul@example.com', JSON.stringify(r.body || r.error?.stack));
  check('register: the account is saved UNVERIFIED and the password is hashed', users[0].is_email_verified === 0 && users[0].password_hash === 'H:Passw0rd1' && users[0].role === 'patient');
  check('register: a 6-digit code was emailed to the user', sent.length === 1 && sent[0].to === 'rahul@example.com' && /^\d{6}$/.test(code()));
  check('register: the code is stored only as a 64-char hash, never in plain text', otps[0].otp_hash.length === 64 && otps[0].otp_hash !== code() && /^[0-9a-f]{64}$/.test(otps[0].otp_hash));
  check('register: response tells the screen the expiry (300 s) and cooldown (60 s)', r.body.expiresInSeconds === 300 && r.body.resendCooldownSeconds === 60 && r.body.emailSent === true);
  check('register: the email body does not contain markup injection from the name', !/<script/i.test(sent[0].html));

  now += 10;
  r = await reg({ name: 'Other Name' });
  check('register again within the cooldown -> 429 and the account details are NOT overwritten', r.status === 429 && r.error.errorCode === 'OTP_COOLDOWN' && users[0].name === 'Rahul Sharma', `${r.status} ${users[0].name}`);

  // ---------------------------------------------------------- login before verifying
  r = await login('rahul@example.com', 'Passw0rd1');
  check('login: unverified patient -> 403 EMAIL_NOT_VERIFIED', r.status === 403 && r.error.errorCode === 'EMAIL_NOT_VERIFIED');
  r = await login('rahul@example.com', 'wrong');
  check('login: wrong password -> 401 (same message as unknown user)', r.status === 401);
  const unk = await login('nobody@example.com', 'x');
  check('login: unknown email gives the same 401 message (no account discovery)', unk.status === 401 && unk.error.message === r.error.message);

  // ---------------------------------------------------------- verification
  const real = code();
  const wrong = real === '000000' ? '111111' : '000000';
  r = await verify(wrong);
  check('verify: wrong code -> 400 OTP_INVALID and says 4 attempts left', r.status === 400 && r.error.errorCode === 'OTP_INVALID' && /4 attempts left/.test(r.error.message), r.error?.message);
  r = await verify('12ab56'); check('verify: non-numeric code -> 400 and does not use up an attempt', r.status === 400 && otps[0].attempts === 1);
  r = await verify('12345'); check('verify: 5-digit code -> 400', r.status === 400);
  r = await verify(real, 'nobody@example.com'); check('verify: unknown email -> generic 400', r.status === 400 && r.error.errorCode === 'OTP_INVALID');
  now += 400; // past the 5-minute expiry
  r = await verify(real);
  check('verify: correct code but EXPIRED -> 400 OTP_EXPIRED', r.status === 400 && r.error.errorCode === 'OTP_EXPIRED', r.error?.message);
  r = await resend();
  check('resend: after the cooldown a new code is emailed', r.status === 200 && r.body.emailSent === true && sent.length === 2, JSON.stringify(r.body || r.error?.message));
  const fresh = code();
  check('resend: the new code replaced the old one (attempts reset)', otps.length === 1 && otps[0].attempts === 0);
  r = await resend();
  check('resend: asking again immediately -> 429 cooldown with seconds', r.status === 429 && r.error.errorCode === 'OTP_COOLDOWN' && /\d+ seconds/.test(r.error.message));
  r = await resend('nobody@example.com');
  check('resend: unknown email gets the SAME success answer (no account discovery) and sends nothing', r.status === 200 && sent.length === 2);

  // brute force: 5 wrong guesses lock the code, even the right one is refused afterwards
  const w = fresh === '000000' ? '111111' : '000000';
  for (let i = 0; i < 4; i++) await verify(w);
  r = await verify(w);
  check('verify: the 5th wrong guess -> 429 OTP_LOCKED', r.status === 429 && r.error.errorCode === 'OTP_LOCKED', `${r.status} ${r.error?.message}`);
  r = await verify(fresh);
  check('verify: after lockout even the CORRECT code is refused', r.status === 429 && r.error.errorCode === 'OTP_LOCKED');
  check('verify: user is still unverified', users[0].is_email_verified === 0);
  now += 61; r = await resend(); const third = code();
  check('resend after lockout gives a working fresh code', r.status === 200 && otps[0].attempts === 0);
  r = await verify(fresh === third ? w : fresh);
  check('verify: the OLD code no longer works', r.status === 400 || r.status === 200 && fresh === third, `${r.status}`);

  r = await verify(third);
  check('verify: correct code -> 200 with token and user, email now verified', r.status === 200 && r.body.token && r.body.user.email === 'rahul@example.com' && users[0].is_email_verified === 1, r.error?.message);
  check('verify: the used code is deleted', otps.length === 0);
  check('verify: the response never contains the password hash', !JSON.stringify(r.body).includes('H:Passw0rd1') && !('password_hash' in r.body.user));
  const token = r.body.token;
  r = await verify(third); check('verify: a second verification attempt -> 400 ALREADY_VERIFIED', r.status === 400 && r.error.errorCode === 'ALREADY_VERIFIED');
  r = await reg(); check('register: an email that is already verified -> 409', r.status === 409);
  r = await login('rahul@example.com', 'Passw0rd1'); check('login: verified patient can log in', r.status === 200 && r.body.token && r.body.user.role === 'patient');
  r = await login('RAHUL@example.com', 'Passw0rd1'); check('login: email is case-insensitive', r.status === 200);

  // ---------------------------------------------------------- hourly cap on codes
  users.push({ id: 50, name: 'Cap User', email: 'cap@example.com', password_hash: 'H:x', role: 'patient', phone: null, profile_photo: null, is_active: 1, is_email_verified: 0, token_version: 0 });
  let last; let sentBefore = sent.length;
  for (let i = 0; i < 6; i++) { now += 61; last = await resend('cap@example.com'); if (i < 5) continue; }
  check('resend: 5 codes per hour are allowed, the 6th is refused (429 OTP_LIMIT)', sent.length - sentBefore === 5 && last.status === 429 && last.error.errorCode === 'OTP_LIMIT', `sent ${sent.length - sentBefore}, last ${last.status} ${last.error?.errorCode}`);
  now += 3600; last = await resend('cap@example.com');
  check('resend: after an hour the cap resets', last.status === 200 && last.body.emailSent === true, `${last.status} ${last.error?.message}`);

  // ---------------------------------------------------------- email delivery problems
  mailFails = true;
  r = await reg({ email: 'nomail@example.com' });
  check('mail down: registration still succeeds (201) and tells the user the email was NOT sent', r.status === 201 && r.body.emailSent === false && /Resend/i.test(r.body.message), JSON.stringify(r.body || r.error?.stack));
  mailFails = false;
  r = await resend('nomail@example.com');
  check('mail down: the user can press Resend IMMEDIATELY (no cooldown penalty for our failure)', r.status === 200 && r.body.emailSent === true, `${r.status} ${r.error?.message}`);
  delete process.env.SMTP_HOST; delete process.env.SMTP_USER; delete process.env.SMTP_PASS;
  r = await reg({ email: 'nosmtp@example.com' });
  check('SMTP not configured: registration succeeds but says the email was not sent (never pretends)', r.status === 201 && r.body.emailSent === false && !r.body.devConsole);
  process.env.EMAIL_DEV_CONSOLE = 'true';
  const warn = console.warn; let printed = ''; console.warn = (...a) => { printed += a.join(' '); };
  now += 61; r = await resend('nosmtp@example.com'); console.warn = warn;
  check('dev console mode: the code is printed in the server console and clearly labelled DEV ONLY', /DEV ONLY/.test(printed) && /\d{6}/.test(printed) && r.body.emailSent === false);
  // (production behaviour is tested in a fresh process by test_env.js)
  delete process.env.EMAIL_DEV_CONSOLE;

  // ---------------------------------------------------------- logout + authenticate middleware
  const auth = async (headers) => { const out = {}; const rq = req({ headers }); await authenticate(rq, {}, (e) => { out.err = e; }); out.req = rq; return out; };
  let a = await auth({ authorization: 'Bearer ' + token });
  check('authenticate: valid token -> user loaded with patientId', !a.err && a.req.user.role === 'patient' && a.req.user.patientId === 1, a.err?.message);
  a = await auth({}); check('authenticate: no token -> 401', a.err?.status === 401);
  a = await auth({ authorization: 'Bearer garbage' }); check('authenticate: garbage token -> 401', a.err?.status === 401);
  a = await auth({ authorization: 'Bearer ' + 'T' + Buffer.from(JSON.stringify({ id: 999, tv: 0 })).toString('base64') }); check('authenticate: token for a deleted user -> 401', a.err?.status === 401);
  const olderToken = 'T' + Buffer.from(JSON.stringify({ id: 1, role: 'patient' })).toString('base64');
  a = await auth({ authorization: 'Bearer ' + olderToken }); check('authenticate: token without a version (pre-upgrade) -> 401', a.err?.status === 401);
  r = await call(ac.logout, req({ user: { id: 1 } }));
  check('logout: bumps token_version on the server', r.status === 200 && users[0].token_version === 1);
  a = await auth({ authorization: 'Bearer ' + token }); check('logout: the old token is now rejected (401)', a.err?.status === 401);
  r = await login('rahul@example.com', 'Passw0rd1'); a = await auth({ authorization: 'Bearer ' + r.body.token }); check('login after logout: a new token works', !a.err);
  users[0].is_active = 0; a = await auth({ authorization: 'Bearer ' + r.body.token }); check('deactivated account: token stops working immediately', a.err?.status === 401);
  r = await login('rahul@example.com', 'Passw0rd1'); check('deactivated account: cannot log in (403)', r.status === 403); users[0].is_active = 1;
  users.push({ id: 60, name: 'Dr X', email: 'dr@example.com', password_hash: 'H:Doctor@123', role: 'doctor', phone: null, profile_photo: null, is_active: 1, is_email_verified: 0, token_version: 0 });
  r = await login('dr@example.com', 'Doctor@123'); check('doctor accounts do not need email verification', r.status === 200 && r.body.user.role === 'doctor');
  users.push({ id: 61, name: 'Unv', email: 'unv@example.com', password_hash: 'H:x', role: 'patient', phone: null, profile_photo: null, is_active: 1, is_email_verified: 0, token_version: 0 });
  patients.push({ user_id: 61 });
  a = await auth({ authorization: 'Bearer ' + 'T' + Buffer.from(JSON.stringify({ id: 61, tv: 0 })).toString('base64') }); check('authenticate: an unverified patient with a token is blocked (403 EMAIL_NOT_VERIFIED)', a.err?.status === 403 && a.err.errorCode === 'EMAIL_NOT_VERIFIED');

  // ---------------------------------------------------------- error handler
  const ApiError = require(P + 'utils/ApiError.js');
  const eh = (err) => { const o = {}; errorHandler(err, {}, { status(s) { o.status = s; return this; }, json(b) { o.body = b; } }, () => {}); return o; };
  const leaked = eh(new Error('SELECT * FROM secret_table failed at /srv/app/db.js'));
  check('error handler: unexpected errors return 500 with a generic message (no SQL / paths leaked)', leaked.status === 500 && leaked.body.message === 'Internal server error' && !JSON.stringify(leaked.body).includes('secret_table'));
  const withDetails = eh(new ApiError(409, 'clash', 'CONFLICTS', { count: 2 }));
  check('error handler: ApiError passes status, message, code and details through', withDetails.status === 409 && withDetails.body.code === 'CONFLICTS' && withDetails.body.details.count === 2);
  const big = eh(Object.assign(new Error('x'), { name: 'MulterError', code: 'LIMIT_FILE_SIZE' }));
  check('error handler: too-large upload -> 413 with a readable message', big.status === 413 && /MB/.test(big.body.message));
  check('error handler: duplicate-key database error -> 409', eh(Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' })).status === 409);
  check('error handler: malformed JSON body -> 400', eh(Object.assign(new Error('x'), { type: 'entity.parse.failed' })).status === 400);
  check('error handler: a 5xx ApiError never exposes its code/details', !('code' in eh(new ApiError(500, 'boom', 'X', { a: 1 })).body) && !('details' in eh(new ApiError(500, 'boom', 'X', { a: 1 })).body));
  done();
})().catch((e) => { console.error('CRASH', e); process.exit(2); });

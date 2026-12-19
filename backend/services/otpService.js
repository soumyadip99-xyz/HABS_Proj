const crypto = require('crypto');
const db = require('../config/db');
const ApiError = require('../utils/ApiError');

const TTL_MIN = Number(process.env.OTP_TTL_MINUTES) || 5;
const COOLDOWN_SEC = Number(process.env.OTP_RESEND_COOLDOWN_SECONDS) || 60;
const MAX_ATTEMPTS = Number(process.env.OTP_MAX_ATTEMPTS) || 5;
const MAX_SENDS_PER_HOUR = 5;

const generateOtp = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0');

// Only a keyed hash is stored. The server secret is mixed in so a leaked table is not directly usable.
const hashOtp = (userId, otp) =>
  crypto.createHmac('sha256', process.env.JWT_SECRET).update(`otp:${userId}:${otp}`).digest('hex');

// Creates (or replaces) the user's code and returns the PLAIN code so it can be emailed.
// Enforces the resend cooldown and a cap of 5 codes per hour. All timing uses the database clock.
async function issueOtp(userId) {
  const [rows] = await db.query(
    `SELECT TIMESTAMPDIFF(SECOND, last_sent_at, NOW()) AS since,
            TIMESTAMPDIFF(MINUTE, window_start, NOW()) AS window_min, send_count
     FROM email_otps WHERE user_id = ?`,
    [userId]
  );
  let sendCount = 1;
  let resetWindow = true;
  if (rows.length) {
    const r = rows[0];
    if (r.since < COOLDOWN_SEC) {
      throw new ApiError(429, `Please wait ${COOLDOWN_SEC - r.since} seconds before requesting another code`, 'OTP_COOLDOWN');
    }
    if (r.window_min < 60) {
      if (r.send_count >= MAX_SENDS_PER_HOUR) throw new ApiError(429, 'Too many codes requested. Please try again in an hour', 'OTP_LIMIT');
      sendCount = r.send_count + 1;
      resetWindow = false;
    }
  }
  const otp = generateOtp();
  const hash = hashOtp(userId, otp);
  if (rows.length) {
    await db.query(
      `UPDATE email_otps SET otp_hash = ?, expires_at = DATE_ADD(NOW(), INTERVAL ? MINUTE), attempts = 0,
              last_sent_at = NOW(), send_count = ?, window_start = ${resetWindow ? 'NOW()' : 'window_start'}
       WHERE user_id = ?`,
      [hash, TTL_MIN, sendCount, userId]
    );
  } else {
    await db.query(
      `INSERT INTO email_otps (user_id, otp_hash, expires_at, attempts, last_sent_at, send_count, window_start)
       VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE), 0, NOW(), 1, NOW())`,
      [userId, hash, TTL_MIN]
    );
  }
  return otp;
}

// If the email could not be delivered, let the user retry immediately instead of waiting out the cooldown.
async function markSendFailed(userId) {
  await db.query('UPDATE email_otps SET last_sent_at = DATE_SUB(NOW(), INTERVAL 1 DAY) WHERE user_id = ?', [userId]);
}

// Checks a code. Every attempt is counted atomically BEFORE comparing, so parallel guesses cannot exceed the limit.
async function verifyOtp(userId, otp) {
  const [upd] = await db.query(
    'UPDATE email_otps SET attempts = attempts + 1 WHERE user_id = ? AND attempts < ? AND expires_at > NOW()',
    [userId, MAX_ATTEMPTS]
  );
  if (!upd.affectedRows) {
    const [rows] = await db.query('SELECT expires_at <= NOW() AS expired FROM email_otps WHERE user_id = ?', [userId]);
    if (!rows.length) throw new ApiError(400, 'No active verification code. Please request a new one', 'OTP_MISSING');
    if (rows[0].expired) throw new ApiError(400, 'This code has expired. Please request a new one', 'OTP_EXPIRED');
    throw new ApiError(429, 'Too many incorrect attempts. Please request a new code', 'OTP_LOCKED');
  }
  const [rows] = await db.query('SELECT otp_hash, attempts FROM email_otps WHERE user_id = ?', [userId]);
  const expected = Buffer.from(hashOtp(userId, otp));
  const actual = Buffer.from(rows[0].otp_hash);
  const ok = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  if (!ok) {
    const left = MAX_ATTEMPTS - rows[0].attempts;
    if (left <= 0) throw new ApiError(429, 'Too many incorrect attempts. Please request a new code', 'OTP_LOCKED');
    throw new ApiError(400, `Incorrect code. ${left} attempt${left === 1 ? '' : 's'} left`, 'OTP_INVALID');
  }
  await db.query('DELETE FROM email_otps WHERE user_id = ?', [userId]);
}

module.exports = { issueOtp, verifyOtp, markSendFailed, hashOtp, TTL_MIN, COOLDOWN_SEC, MAX_ATTEMPTS };

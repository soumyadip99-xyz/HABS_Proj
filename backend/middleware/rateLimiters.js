const rateLimit = require('express-rate-limit');

const num = (name, fallback) => Number(process.env[name]) || fallback;

const make = (windowMs, max, message, extra = {}) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message },
    ...extra,
  });

const MIN = 60 * 1000;

module.exports = {
  // generic protection for the whole API
  api: make(15 * MIN, num('RATE_LIMIT_API_MAX', 300), 'Too many requests. Please slow down and try again later.'),
  // only FAILED logins count, so normal users are never blocked by successful logins
  login: make(15 * MIN, num('RATE_LIMIT_LOGIN_MAX', 10), 'Too many login attempts. Please try again in 15 minutes.', { skipSuccessfulRequests: true }),
  register: make(60 * MIN, num('RATE_LIMIT_REGISTER_MAX', 10), 'Too many registration attempts. Please try again later.'),
  otp: make(15 * MIN, num('RATE_LIMIT_OTP_MAX', 10), 'Too many verification attempts. Please try again in 15 minutes.'),
  pdf: make(15 * MIN, num('RATE_LIMIT_PDF_MAX', 40), 'Too many downloads. Please try again later.'),
  upload: make(15 * MIN, num('RATE_LIMIT_UPLOAD_MAX', 10), 'Too many uploads. Please try again later.'),
};

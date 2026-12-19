const ApiError = require('./ApiError');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const clean = (v) => (typeof v === 'string' ? v.trim() : v);

const requireFields = (body, fields) => {
  const missing = fields.filter((f) => body[f] === undefined || body[f] === null || String(body[f]).trim() === '');
  if (missing.length) throw new ApiError(400, `Please provide: ${missing.join(', ')}`);
};

const validateEmail = (email) => {
  if (!EMAIL_RE.test(email || '')) throw new ApiError(400, 'Please enter a valid email address');
};

const validatePassword = (password) => {
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    throw new ApiError(400, 'Password must be 8 to 72 characters long');
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new ApiError(400, 'Password must contain at least one letter and one number');
  }
};

const validateName = (name) => {
  if (typeof name !== 'string' || name.trim().length < 2 || name.length > 100) {
    throw new ApiError(400, 'Name must be between 2 and 100 characters');
  }
};

const validatePhone = (phone) => {
  if (phone && !/^[0-9+\-\s]{7,15}$/.test(phone)) {
    throw new ApiError(400, 'Phone number must contain 7 to 15 digits');
  }
};

const isValidDate = (s) => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

const isValidTime = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(s);

const toId = (value, name = 'id') => {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new ApiError(400, `Invalid ${name}`);
  return n;
};

module.exports = {
  clean, requireFields, validateEmail, validatePassword, validateName, validatePhone,
  isValidDate, isValidTime, toId,
};

const jwt = require('jsonwebtoken');
const db = require('../config/db');
const ApiError = require('../utils/ApiError');

// Verifies the JWT, then loads the user fresh from MySQL so that a deactivated account
// or a logged-out session (token_version changed) loses access immediately.
const authenticate = async (req, res, next) => {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new ApiError(401, 'Please log in to continue');

    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch {
      throw new ApiError(401, 'Your session has expired. Please log in again');
    }

    const [rows] = await db.query(
      'SELECT id, name, email, role, phone, profile_photo, is_active, is_email_verified, token_version FROM users WHERE id = ?',
      [payload.id]
    );
    if (!rows.length || !rows[0].is_active) throw new ApiError(401, 'Account not found or deactivated');
    if (payload.tv !== rows[0].token_version) throw new ApiError(401, 'Your session has ended. Please log in again');

    const user = rows[0];
    if (user.role === 'patient') {
      if (!user.is_email_verified) throw new ApiError(403, 'Please verify your email address first', 'EMAIL_NOT_VERIFIED');
      const [p] = await db.query('SELECT id FROM patients WHERE user_id = ?', [user.id]);
      user.patientId = p.length ? p[0].id : null;
    } else if (user.role === 'doctor') {
      const [d] = await db.query('SELECT id FROM doctors WHERE user_id = ?', [user.id]);
      user.doctorId = d.length ? d[0].id : null;
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
};

// Role-based authorization: authorize('admin'), authorize('doctor', 'admin') ...
const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return next(new ApiError(403, 'You do not have permission to do this'));
  }
  next();
};

module.exports = { authenticate, authorize };

const router = require('express').Router();
const c = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const limiters = require('../middleware/rateLimiters');

router.post('/register', limiters.register, c.register);
router.post('/verify-email', limiters.otp, c.verifyEmail);
router.post('/resend-otp', limiters.otp, c.resendOtp);
router.post('/login', limiters.login, c.login);
router.post('/logout', authenticate, c.logout);
router.get('/me', authenticate, c.me);

module.exports = router;

const router = require('express').Router();
const c = require('../controllers/patientController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize('patient'));
router.get('/me', c.getMe);
router.put('/me', c.updateMe);

module.exports = router;

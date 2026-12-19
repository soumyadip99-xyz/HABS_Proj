const router = require('express').Router();
const c = require('../controllers/medicalController');
const { authenticate, authorize } = require('../middleware/auth');
const limiters = require('../middleware/rateLimiters');

router.use(authenticate);
// Medical data must never be cached by the browser or a proxy.
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

// patient (own data only - the id always comes from the login token, never from the request)
router.get('/history/me', authorize('patient'), c.getMyHistory);
router.put('/history/me', authorize('patient'), c.putMyHistory);
router.get('/prescriptions/my', authorize('patient'), c.myPrescriptions);

// patient (owner) or doctor (author). Admin is deliberately NOT allowed.
router.get('/prescriptions/:id/pdf', authorize('patient', 'doctor'), limiters.pdf, c.prescriptionPdf);
router.get('/prescriptions/:id', authorize('patient', 'doctor'), c.getPrescription);

// doctor (only for their own confirmed/completed appointments)
router.get('/appointments/:id', authorize('doctor'), c.doctorRecord);
router.put('/appointments/:id/prescription', authorize('doctor'), c.savePrescription);

module.exports = router;

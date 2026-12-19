const router = require('express').Router();
const c = require('../controllers/appointmentController');
const documents = require('../controllers/documentController');
const limiters = require('../middleware/rateLimiters');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate);

// patient
router.post('/', authorize('patient'), c.create);
router.get('/my', authorize('patient'), c.myList);
router.get('/my/stats', authorize('patient'), c.myStats);
router.patch('/:id/cancel', authorize('patient'), c.cancel);

// doctor (fixed paths must come before /:id)
router.get('/doctor', authorize('doctor'), c.doctorList);
router.get('/doctor/stats', authorize('doctor'), c.doctorStats);

// doctor + admin
router.patch('/:id/status', authorize('doctor', 'admin'), c.setStatus);

// PDF confirmation: patient, doctor or admin (ownership is checked inside the controller)
router.get('/:id/receipt', limiters.pdf, documents.receipt);

// any logged-in user (ownership is checked inside the controller)
router.get('/:id', c.getOne);

module.exports = router;

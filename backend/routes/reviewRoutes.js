const router = require('express').Router();
const c = require('../controllers/reviewController');
const { authenticate, authorize } = require('../middleware/auth');

// public: the reviews shown on a doctor's page
router.get('/doctor/:doctorId', c.forDoctor);

// patient: own review of one completed appointment
router.get('/appointments/:id', authenticate, authorize('patient'), c.getMine);
router.put('/appointments/:id', authenticate, authorize('patient'), c.save);
router.delete('/appointments/:id', authenticate, authorize('patient'), c.removeMine);

// admin moderation (hide / show - reviews are never silently deleted by the admin)
router.get('/admin', authenticate, authorize('admin'), c.adminList);
router.patch('/admin/:id/visibility', authenticate, authorize('admin'), c.adminSetVisibility);

module.exports = router;

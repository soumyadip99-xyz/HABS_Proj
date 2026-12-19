const router = require('express').Router();
const c = require('../controllers/scheduleController');
const { authenticate, authorize } = require('../middleware/auth');

// Fixed paths first - they must come before "/:doctorId".
router.get('/holidays', c.holidays);                                                        // public
router.post('/holidays', authenticate, authorize('admin'), c.addHoliday);
router.delete('/holidays/:id', authenticate, authorize('admin'), c.removeHoliday);

router.get('/me', authenticate, authorize('doctor'), c.mine);                               // doctor self-service
router.put('/me', authenticate, authorize('doctor'), c.updateMine);
router.get('/me/time-off', authenticate, authorize('doctor'), c.listOff);
router.post('/me/time-off', authenticate, authorize('doctor'), c.addOff);
router.delete('/me/time-off/:id', authenticate, authorize('doctor'), c.removeOff);

router.get('/:doctorId', c.weekly);                                                         // public
router.get('/:doctorId/slots', c.slots);                                                    // public
router.get('/:doctorId/availability', c.availability);                                      // public
router.put('/:doctorId', authenticate, authorize('admin'), c.replace);

module.exports = router;

const router = require('express').Router();
const admin = require('../controllers/adminController');
const departments = require('../controllers/departmentController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize('admin'));

router.get('/stats', admin.stats);
router.get('/departments', departments.listAll);

router.get('/doctors', admin.listDoctors);
router.post('/doctors', admin.createDoctor);
router.put('/doctors/:id', admin.updateDoctor);
router.delete('/doctors/:id', admin.deactivateDoctor);

router.get('/patients', admin.listPatients);

router.get('/appointments', admin.listAppointments);
router.delete('/appointments/:id', admin.deleteAppointment);

module.exports = router;

const router = require('express').Router();
const c = require('../controllers/departmentController');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/', c.list); // public
router.post('/', authenticate, authorize('admin'), c.create);
router.put('/:id', authenticate, authorize('admin'), c.update);
router.delete('/:id', authenticate, authorize('admin'), c.remove);

module.exports = router;

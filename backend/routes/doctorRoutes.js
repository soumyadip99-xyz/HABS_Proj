const router = require('express').Router();
const c = require('../controllers/doctorController');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/', c.list);                                             // public
router.get('/filters', c.filters);                                   // public, must stay above /:id
router.get('/me', authenticate, authorize('doctor'), c.me);          // must stay above /:id
router.get('/:id', c.getOne);                                        // public

module.exports = router;

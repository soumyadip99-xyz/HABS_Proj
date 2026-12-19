const router = require('express').Router();
const multer = require('multer');
const c = require('../controllers/profileController');
const ApiError = require('../utils/ApiError');
const { authenticate, authorize } = require('../middleware/auth');
const limiters = require('../middleware/rateLimiters');

const MAX_BYTES = (Number(process.env.PROFILE_PHOTO_MAX_MB) || 2) * 1024 * 1024;
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];

const upload = multer({
  storage: multer.memoryStorage(), // file is checked in memory before anything is written anywhere
  limits: { fileSize: MAX_BYTES, files: 1, fields: 0 },
  fileFilter: (req, file, cb) =>
    ALLOWED.includes(file.mimetype) ? cb(null, true) : cb(new ApiError(400, 'Only JPG, PNG and WebP images are allowed')),
}).single('photo');

router.use(authenticate, authorize('doctor', 'patient'));
router.put('/photo', limiters.upload, (req, res, next) => upload(req, res, (err) => (err ? next(err) : next())), c.uploadPhoto);
router.delete('/photo', c.removePhoto);

module.exports = router;

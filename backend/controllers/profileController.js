const crypto = require('crypto');
const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const storage = require('../services/storage');
const { photoUrl } = require('../utils/photoUrl');

// Real file type check: the first bytes of the file ("magic numbers"), not the file name or the
// Content-Type header, which a client can fake.
function detectImage(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg' };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png' };
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return { ext: 'webp' };
  return null;
}

// PUT /api/profile/photo   (doctor or patient) - always acts on the logged-in user, never on an id from the request
exports.uploadPhoto = asyncHandler(async (req, res) => {
  if (!req.file) throw new ApiError(400, 'Please choose an image to upload');
  const type = detectImage(req.file.buffer);
  if (!type) throw new ApiError(400, 'That file is not a valid JPG, PNG or WebP image');

  const filename = `u${req.user.id}-${crypto.randomBytes(12).toString('hex')}.${type.ext}`;
  const ref = await storage.save(req.file.buffer, filename);
  const previous = req.user.profile_photo;
  try {
    await db.query('UPDATE users SET profile_photo = ? WHERE id = ?', [ref, req.user.id]);
  } catch (err) {
    await storage.remove(ref); // do not leave an orphan file behind
    throw err;
  }
  if (previous) storage.remove(previous).catch(() => {});
  res.json({ message: 'Profile photo updated', photo_url: photoUrl(ref) });
});

// DELETE /api/profile/photo
exports.removePhoto = asyncHandler(async (req, res) => {
  const previous = req.user.profile_photo;
  await db.query('UPDATE users SET profile_photo = NULL WHERE id = ?', [req.user.id]);
  if (previous) storage.remove(previous).catch(() => {});
  res.json({ message: 'Profile photo removed', photo_url: null });
});

const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validators');

// POST /api/contact
// The project keeps exactly six tables, so messages are validated and logged
// instead of stored. Replace the console.log with an e-mail service if needed.
exports.send = asyncHandler(async (req, res) => {
  const b = req.body || {};
  v.requireFields(b, ['name', 'email', 'message']);
  v.validateName(v.clean(b.name));
  v.validateEmail(v.clean(b.email));
  const message = v.clean(b.message);
  if (message.length < 10) throw new ApiError(400, 'Message must be at least 10 characters');
  if (message.length > 1000) throw new ApiError(400, 'Message can be at most 1000 characters');
  console.log(`[contact] ${v.clean(b.name)} <${v.clean(b.email)}>: ${message}`);
  res.json({ message: 'Thank you! Your message has been sent. We will get back to you soon' });
});

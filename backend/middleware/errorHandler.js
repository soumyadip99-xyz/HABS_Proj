const notFound = (req, res) => {
  res.status(404).json({ message: 'Route not found' });
};

const MAX_MB = Number(process.env.PROFILE_PHOTO_MAX_MB) || 2;

// Centralized error handler - every error ends up here.
// Server-side details are logged; clients only get safe messages.
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Invalid JSON in request body' });
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'Request body is too large' });
  if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: `Image is too large. Maximum size is ${MAX_MB} MB` });
    return res.status(400).json({ message: 'Invalid file upload' });
  }
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'That record already exists' });
  if (err.code === 'CORS_DENIED') return res.status(403).json({ message: 'Origin not allowed' });

  const status = err.status || 500;
  if (status >= 500) console.error(err);
  const body = { message: status >= 500 ? 'Internal server error' : err.message };
  if (err.errorCode && status < 500) body.code = err.errorCode;
  if (err.details && status < 500) body.details = err.details;
  res.status(status).json(body);
};

module.exports = { notFound, errorHandler };

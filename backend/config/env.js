// Loads .env and checks that the important settings are safe before the server starts.
require('dotenv').config();

const isProd = process.env.NODE_ENV === 'production';

const smtpConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

function validateEnv() {
  const problems = [];
  const secret = process.env.JWT_SECRET || '';
  if (secret.length < 32 || /replace_with|change_me|your_secret|secret123/i.test(secret)) {
    problems.push('JWT_SECRET is missing, too short (<32 chars) or still a placeholder. Run "npm run gen-secret" and paste the result into backend/.env');
  }
  if (isProd) {
    if (!process.env.CLIENT_URL) problems.push('CLIENT_URL must be set in production (your frontend URL).');
    if (process.env.EMAIL_DEV_CONSOLE === 'true') problems.push('EMAIL_DEV_CONSOLE=true is not allowed in production.');
    if (!smtpConfigured()) problems.push('SMTP_HOST / SMTP_USER / SMTP_PASS must be set in production, otherwise patients cannot verify their email.');
    if (!process.env.API_PUBLIC_URL) problems.push('API_PUBLIC_URL must be set in production so profile image links work.');
    if ((process.env.STORAGE_DRIVER || 'local') === 'local') {
      console.warn('[warn] STORAGE_DRIVER=local: uploaded photos are lost on hosts with an ephemeral disk. Use cloudinary or a persistent disk.');
    }
  }
  return problems;
}

module.exports = { isProd, smtpConfigured, validateEnv };

const nodemailer = require('nodemailer');
const ApiError = require('../utils/ApiError');
const { smtpConfigured, isProd } = require('../config/env');

let transporter;
const getTransporter = () => {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 465;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465, // 465 = implicit TLS (Gmail); 587 = STARTTLS
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Sends the verification code. Throws if the email could not be sent.
// Returns { devConsole: true } only in the explicit development fallback.
async function sendOtpEmail({ to, name, otp, minutes }) {
  if (!smtpConfigured()) {
    if (process.env.EMAIL_DEV_CONSOLE === 'true' && !isProd) {
      console.warn(`[DEV ONLY - SMTP not configured] Verification code for ${to}: ${otp}`);
      return { devConsole: true };
    }
    throw new ApiError(503, 'Email service is not configured');
  }
  const hospital = process.env.HOSPITAL_NAME || 'CarePoint Hospital';
  await getTransporter().sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to,
    subject: `${otp} is your ${hospital} verification code`,
    text: `Hello ${name},\n\nYour verification code is ${otp}.\nIt expires in ${minutes} minutes. If you did not create an account, ignore this email.\n\n${hospital}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto">
      <h2 style="color:#124e87">${esc(hospital)}</h2>
      <p>Hello ${esc(name)},</p>
      <p>Use this code to verify your email address:</p>
      <p style="font-size:32px;letter-spacing:8px;font-weight:bold;color:#124e87">${otp}</p>
      <p>It expires in ${minutes} minutes. If you did not create an account, you can ignore this email.</p></div>`,
  });
  return { devConsole: false };
}

module.exports = { sendOtpEmail };

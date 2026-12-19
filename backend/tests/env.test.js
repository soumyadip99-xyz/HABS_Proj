// Run in a FRESH process with production settings, exactly like a real deployment.
const { P, stubs, check, done } = require('./harness.js');
stubs.nodemailer = { createTransport: () => ({ sendMail: async () => {} }) };
const mode = process.argv[2];
(async () => {
  const { validateEnv } = require(P + 'config/env.js');
  const { sendOtpEmail } = require(P + 'services/mailService.js');
  let printed = ''; const w = console.warn; console.warn = (...a) => { printed += a.join(' '); };
  let err = null; let res = null;
  try { res = await sendOtpEmail({ to: 'a@b.c', name: 'A', otp: '123456', minutes: 5 }); } catch (e) { err = e; }
  console.warn = w;
  const problems = validateEnv();
  if (mode === 'prod-devconsole') {
    check('PRODUCTION + EMAIL_DEV_CONSOLE=true + no SMTP: the OTP is NOT printed anywhere', !/123456/.test(printed), printed);
    check('PRODUCTION: sending fails with 503 instead of pretending to work', err && err.status === 503 && !res, String(err));
    check('PRODUCTION: the server REFUSES TO START (EMAIL_DEV_CONSOLE=true is rejected)', problems.some((p) => /EMAIL_DEV_CONSOLE/.test(p)), JSON.stringify(problems));
    check('PRODUCTION: missing SMTP, CLIENT_URL and API_PUBLIC_URL are all reported at start-up', problems.some((p) => /SMTP/.test(p)) && problems.some((p) => /CLIENT_URL/.test(p)) && problems.some((p) => /API_PUBLIC_URL/.test(p)), JSON.stringify(problems));
  } else if (mode === 'dev-devconsole') {
    check('DEVELOPMENT + EMAIL_DEV_CONSOLE=true + no SMTP: the code is printed, labelled DEV ONLY', /DEV ONLY/.test(printed) && /123456/.test(printed) && res && res.devConsole === true);
    check('DEVELOPMENT: server starts (a proper JWT_SECRET is set)', problems.length === 0, JSON.stringify(problems));
  } else if (mode === 'placeholder') {
    check('a placeholder / short JWT_SECRET stops the server from starting', problems.some((p) => /JWT_SECRET/.test(p)), JSON.stringify(problems));
  } else if (mode === 'prod-ok') {
    check('PRODUCTION with everything configured: no start-up problems', problems.length === 0, JSON.stringify(problems));
  }
  done();
})();

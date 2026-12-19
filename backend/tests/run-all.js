// Runs every offline test. No MySQL, no internet and no running server are needed.   Run:  npm test
const { spawnSync } = require('child_process');
const path = require('path');

const secret = 'a1b2'.repeat(16);
const runs = [
  ['SQL column names vs. the schema', 'check_sql.js', []],
  ['Server wiring: routes, handlers, website calls', 'routes.test.js', []],
  ['Server start-up (real server.js boots)', 'boot.test.js', []],
  ['Server start-up with an un-applied migration', 'boot.test.js', ['pending']],
  ['Scheduling logic (slots, leave, holidays)', 'availability.test.js', []],
  ['Doctor search, schedule, leave, holidays', 'controllers.test.js', []],
  ['PDFs, prescriptions, reviews, photo uploads', 'more.test.js', []],
  ['Email OTP, login, logout, error handler', 'auth.test.js', []],
  ['Production safety: production + dev console', 'env.test.js', ['prod-devconsole'], { NODE_ENV: 'production', EMAIL_DEV_CONSOLE: 'true' }],
  ['Production safety: development + dev console', 'env.test.js', ['dev-devconsole'], { NODE_ENV: 'development', EMAIL_DEV_CONSOLE: 'true' }],
  ['Production safety: placeholder secret', 'env.test.js', ['placeholder'], { NODE_ENV: 'development', JWT_SECRET: 'replace_with_a_long_random_secret_string_123456' }],
  ['Production safety: fully configured', 'env.test.js', ['prod-ok'], { NODE_ENV: 'production', CLIENT_URL: 'https://a.example', API_PUBLIC_URL: 'https://b.example', SMTP_HOST: 'h', SMTP_USER: 'u', SMTP_PASS: 'p', STORAGE_DRIVER: 'cloudinary' }],
];

let failed = 0; let totalPass = 0;
for (const [label, file, args, env = {}] of runs) {
  const r = spawnSync(process.execPath, [path.join(__dirname, file), ...args], { encoding: 'utf8', env: { ...process.env, JWT_SECRET: secret, ...env } });
  const out = (r.stdout || '') + (r.stderr || '');
  const fails = out.split('\n').filter((l) => l.startsWith('FAIL') || l.startsWith('PROBLEM') || l.startsWith('CRASH'));
  const m = /(\d+) passed, (\d+) failed/.exec(out);
  const passed = m ? Number(m[1]) : (r.status === 0 ? 1 : 0);
  totalPass += passed;
  const ok = r.status === 0;
  if (!ok) failed += 1;
  console.log(`${ok ? 'OK  ' : 'FAIL'}  ${label}${m ? ` (${m[1]} checks)` : ''}`);
  if (!ok) { fails.forEach((l) => console.log('      ' + l)); if (!fails.length) console.log(out.split('\n').slice(-8).map((l) => '      ' + l).join('\n')); }
}
console.log(`\n${failed === 0 ? 'ALL TESTS PASSED' : failed + ' test group(s) FAILED'}  (${totalPass} checks passed)`);
process.exit(failed ? 1 : 0);

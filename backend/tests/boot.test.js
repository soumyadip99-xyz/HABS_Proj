// Boots the REAL server.js (with stand-ins for Express, the HTTP port and MySQL) to prove that start-up completes.
// Usage: node boot.test.js            -> database is up to date
//        node boot.test.js pending    -> one migration has not been applied yet
const fs = require('fs');
const path = require('path');
const { P, fakeDb, stubs, check, done } = require('./harness.js');

const mode = process.argv[2] || 'ok';
process.env.JWT_SECRET = 'a1b2'.repeat(16);
process.env.NODE_ENV = 'development';

const calls = [];
const app = function app() {};
['use', 'get', 'post', 'set', 'disable'].forEach((m) => { app[m] = (...a) => { calls.push([m, ...a]); return app; }; });
let listenedOn = null; let exitCode = null;
// Like real Express, this Router THROWS when a route is given something that is not a function.
const strictRouter = () => {
  const r = {};
  ['get', 'post', 'put', 'patch', 'delete', 'use'].forEach((m) => {
    r[m] = (...args) => {
      args.flat().filter((a) => typeof a !== 'string').forEach((f) => {
        if (typeof f !== 'function') throw new Error(`Route.${m}() requires a callback function but got a ${Object.prototype.toString.call(f)}`);
      });
      return r;
    };
  });
  return r;
};
stubs.express = Object.assign(() => app, { Router: strictRouter, json: () => () => {}, static: () => () => {} });
stubs.helmet = () => function helmetMw() {};
stubs.cors = () => function corsMw() {};
stubs.multer = Object.assign(() => ({ single: () => () => {} }), { memoryStorage: () => ({}) });
stubs['express-rate-limit'] = () => function limiter() {};
stubs['socket.io'] = { Server: class { use() {} on() {} } };
stubs.http = { createServer: () => ({ listen: (port, cb) => { listenedOn = port; setImmediate(cb); } }) };
const realExit = process.exit; process.exit = (c) => { exitCode = c; };
const logs = []; const origLog = console.log; const origErr = console.error;
console.log = (...a) => logs.push(a.join(' ')); console.error = (...a) => logs.push(a.join(' '));

const migrations = fs.readdirSync(path.join(P, '..', 'database', 'migrations')).filter((f) => f.endsWith('.sql')).sort();
fakeDb.handler = (sql) => {
  sql = sql.replace(/\s+/g, ' ');
  if (/^SELECT 1/.test(sql)) return [{ 1: 1 }];
  if (/CREATE TABLE IF NOT EXISTS schema_migrations/.test(sql)) return {};
  if (/SELECT name FROM schema_migrations/.test(sql)) return (mode === 'pending' ? migrations.slice(0, -1) : migrations).map((name) => ({ name }));
  return [];
};

(async () => {
  let loadError = null;
  try { require(path.join(P, 'server.js')); } catch (e) { loadError = e; }
  await new Promise((r) => setTimeout(r, 300)); // let the "listening" callback finish
  console.log = origLog; console.error = origErr; process.exit = realExit;

  check('server.js starts without crashing', !loadError, loadError && loadError.stack.split('\n').slice(0, 3).join(' | '));
  check('it listens on a port', listenedOn === 5000 || Number(process.env.PORT) === listenedOn, String(listenedOn));
  const mounted = calls.filter((c) => c[0] === 'use' && typeof c[1] === 'string').map((c) => c[1]);
  const expected = ['/api/auth', '/api/profile', '/api/notifications', '/api/medical', '/api/reviews', '/api/doctors', '/api/patients', '/api/departments', '/api/appointments', '/api/schedules', '/api/admin', '/api/contact'];
  check('all 12 route groups are mounted', expected.every((p) => mounted.includes(p)), 'missing: ' + expected.filter((p) => !mounted.includes(p)).join(', '));
  const idx = (name) => calls.findIndex((c) => c[0] === 'use' && typeof c[1] === 'function' && c[1].name === name);
  const firstRoute = calls.findIndex((c) => c[0] === 'use' && typeof c[1] === 'string' && c[1].startsWith('/api/'));
  check('security headers (helmet) and CORS are registered BEFORE any route', idx('helmetMw') >= 0 && idx('corsMw') >= 0 && idx('helmetMw') < firstRoute && idx('corsMw') < firstRoute);
  check('the API-wide rate limiter is registered before the routes', calls.findIndex((c) => c[0] === 'use' && c[1] === '/api' && typeof c[2] === 'function') >= 0 && calls.findIndex((c) => c[0] === 'use' && c[1] === '/api' && typeof c[2] === 'function') < firstRoute);
  check('the health-check route exists', calls.some((c) => c[0] === 'get' && c[1] === '/api/health'));
  check('"x-powered-by" is disabled', calls.some((c) => c[0] === 'disable' && c[1] === 'x-powered-by'));
  check('error handling is registered last (404 then error handler)', calls.slice(-2).every((c) => c[0] === 'use' && typeof c[1] === 'function'));
  if (mode === 'pending') {
    check('an un-applied migration stops the server with a clear "npm run migrate" message', exitCode === 1 && logs.some((l) => /npm run migrate/.test(l)), `exit=${exitCode} logs=${logs.slice(-3).join(' | ')}`);
  } else {
    check('up-to-date database: the server keeps running (no exit)', exitCode === null, `exit code ${exitCode}; ${logs.slice(-3).join(' | ')}`);
    check('"MySQL connected" is reported', logs.some((l) => /MySQL connected/.test(l)));
    check('appointment reminders are started', logs.some((l) => /reminders on/i.test(l)));
  }
  done();
})();

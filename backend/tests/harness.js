// Runs the REAL backend controllers with a fake database and fake req/res objects (no MySQL, no Express needed).
const Module = require('module');
const path = require('path');
const P = path.join(__dirname, '..') + path.sep;

const fakeDb = { handler: () => { throw new Error('no handler set'); }, log: [] };
const record = (kind, sql, params) => fakeDb.log.push({ kind, sql: String(sql).replace(/\s+/g, ' ').trim(), params });
const conn = () => ({
  query: async (sql, params) => { record('conn', sql, params); return [fakeDb.handler(sql, params, true)]; },
  beginTransaction: async () => record('tx', 'BEGIN'), commit: async () => record('tx', 'COMMIT'), rollback: async () => record('tx', 'ROLLBACK'), release: () => {},
});
fakeDb.query = async (sql, params) => { record('db', sql, params); return [fakeDb.handler(sql, params, false)]; };
fakeDb.getConnection = async () => conn();

const stubs = {
  dotenv: { config() {} },
  'mysql2/promise': { createPool: () => fakeDb },
  // packages that only matter at run time, not for checking wiring/logic (tests override these when they need to)
  jsonwebtoken: { sign: () => 'T', verify: () => ({}) },
  bcryptjs: { hash: async (p) => 'H:' + p, compare: async (p, h) => h === 'H:' + p },
  nodemailer: { createTransport: () => ({ sendMail: async () => {} }) },
  pdfkit: class {},
  'socket.io': { Server: class {} },
};
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (Object.prototype.hasOwnProperty.call(stubs, request)) return stubs[request];
  return origLoad.apply(this, arguments);
};
const dbPath = require.resolve(P + 'config/db.js');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakeDb };

function req(over = {}) { return { params: {}, query: {}, body: {}, headers: {}, user: {}, ...over }; }

// Calls an express-style handler and resolves with { status, body, error }.
function call(handler, request) {
  return new Promise((resolve) => {
    const out = { status: 200, body: undefined, error: null, headers: {} };
    const res = {
      status(s) { out.status = s; return this; },
      json(b) { out.body = b; resolve(out); return this; },
      send(b) { out.body = b; resolve(out); return this; },
      set(h) { Object.assign(out.headers, h); return this; },
    };
    handler(request, res, (err) => { out.error = err; if (err) out.status = err.status || 500; resolve(out); });
  });
}

let pass = 0, fail = 0;
const check = (name, ok, extra = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '   <-- ' + extra}`); };
const done = () => { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); };

module.exports = { P, fakeDb, stubs, req, call, check, done };

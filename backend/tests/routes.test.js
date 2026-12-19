// Checks the WIRING of the server: every route has real handler functions, no route is hidden behind an earlier
// "/:id" route, and every API call the website makes matches a route that really exists.
const fs = require('fs');
const path = require('path');
const { P, stubs, check, done } = require('./harness.js');

// A tiny stand-in for express.Router() that just records what is registered.
const makeRouter = () => {
  const routes = [];
  const r = { routes };
  ['get', 'post', 'put', 'patch', 'delete'].forEach((m) => { r[m] = (p, ...h) => { routes.push({ method: m.toUpperCase(), path: p, handlers: h }); return r; }; });
  r.use = (...h) => { routes.push({ method: 'USE', path: '*', handlers: h }); return r; };
  return r;
};
stubs.express = Object.assign(() => ({}), { Router: makeRouter, json: () => () => {}, static: () => () => {} });
stubs.multer = Object.assign(() => ({ single: () => () => {} }), { memoryStorage: () => ({}) });
stubs['express-rate-limit'] = () => () => {};

// which route file is mounted where (read from server.js, so this can never go out of date)
const server = fs.readFileSync(path.join(P, 'server.js'), 'utf8');
const mounts = [...server.matchAll(/app\.use\('([^']+)',\s*require\('\.\/routes\/(\w+)'\)\)/g)].map((m) => ({ prefix: m[1], file: m[2] }));
check(`server.js mounts route files (found ${mounts.length})`, mounts.length >= 10, 'could not read the app.use(...) lines from server.js');

const table = []; // { method, full, handlers, file, index }
for (const { prefix, file } of mounts) {
  let router;
  try { router = require(path.join(P, 'routes', file + '.js')); } catch (e) { check(`${file}: loads without crashing`, false, e.message.split('\n')[0]); continue; }
  check(`${file}: loads without crashing`, true);
  router.routes.forEach((r, index) => {
    const label = `${file}: ${r.method} ${r.path}`;
    const bad = r.handlers.map((h, i) => [h, i]).filter(([h]) => typeof h !== 'function').map(([, i]) => i + 1);
    check(`${label} - every handler is a real function`, r.handlers.length > 0 && bad.length === 0, `handler number(s) ${bad.join(', ') || '(none given)'} is undefined - the controller probably does not export it`);
    if (r.method !== 'USE') table.push({ method: r.method, full: prefix + (r.path === '/' ? '' : r.path), handlers: r.handlers, file, index });
  });
}

const toRegex = (p) => new RegExp('^' + p.split('/').map((seg) => (seg.startsWith(':') ? '[^/]+' : seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('/') + '$');
const sample = (p) => p.replace(/:\w+/g, 'x');

// a fixed path such as "/me" placed AFTER "/:id" can never be reached
const shadowed = [];
table.forEach((late, j) => {
  table.slice(0, j).forEach((early) => {
    if (early.method === late.method && early.file === late.file && /:/.test(early.full) && early.full !== late.full && toRegex(early.full).test(sample(late.full)) && !/:/.test(late.full)) shadowed.push(`${late.method} ${late.full} is hidden behind ${early.method} ${early.full}`);
  });
});
check('no fixed route is hidden behind an earlier "/:id" route', shadowed.length === 0, shadowed.join(' | '));

// every API call made by the website must match a real route
const feDir = path.join(P, '..', 'frontend', 'src');
if (fs.existsSync(feDir)) {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.jsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
  const calls = [];
  for (const f of walk(feDir)) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/\bapi\.(get|post|put|patch|delete)\(\s*(`[^`]*`|'[^']*'|"[^"]*")/g)) calls.push({ method: m[1].toUpperCase(), raw: m[2], f });
    for (const m of src.matchAll(/\bdownloadFile\(\s*(`[^`]*`|'[^']*'|"[^"]*")/g)) calls.push({ method: 'GET', raw: m[1], f });
  }
  const missing = [];
  for (const c of calls) {
    const url = c.raw.slice(1, -1).replace(/\$\{[^}]*\}/g, ':p').split('?')[0];
    if (!url.startsWith('/')) continue;
    const full = '/api' + url;
    if (!table.some((r) => r.method === c.method && toRegex(r.full).test(full.replace(/:p/g, 'x')))) missing.push(`${c.method} ${url}  (used in ${path.relative(feDir, c.f)})`);
  }
  check(`all ${calls.length} API calls made by the website match a real route`, missing.length === 0, '\n      ' + [...new Set(missing)].join('\n      '));
} else {
  console.log('  SKIP  website-to-API check (frontend folder not found next to backend)');
}

// handy summary
const used = new Set(table.flatMap((r) => r.handlers));
console.log(`  info  ${table.length} routes registered`);
done();

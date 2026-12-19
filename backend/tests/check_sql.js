// Checks every table and column name used in the backend's SQL against database/schema.sql + database/migrations.
// Catches typos such as "appointmnt_date" without needing MySQL.   Run:  npm run check:sql
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const schema = {};

function addTables(raw) {
  const sql = raw.replace(/--[^\n]*/g, '');
  for (const m of sql.matchAll(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?`?(\w+)`?\s*\((.*?)\)\s*ENGINE/gis)) {
    const cols = new Set();
    for (let line of m[2].split(/,\s*\n/)) {
      line = line.trim();
      if (!line || /^(PRIMARY|UNIQUE|KEY|INDEX|CONSTRAINT|FOREIGN|CHECK)\b/i.test(line)) continue;
      const mm = /^`?(\w+)`?\s+\w+/.exec(line);
      if (mm) cols.add(mm[1]);
    }
    schema[m[1]] = cols;
  }
  for (const m of sql.matchAll(/ALTER TABLE\s+(\w+)\s+(.*?);/gis)) {
    for (const c of m[2].matchAll(/ADD COLUMN\s+(\w+)/gi)) (schema[m[1]] = schema[m[1]] || new Set()).add(c[1]);
  }
}

addTables(fs.readFileSync(path.join(ROOT, 'database', 'schema.sql'), 'utf8'));
const migDir = path.join(ROOT, 'database', 'migrations');
fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort().forEach((f) => addTables(fs.readFileSync(path.join(migDir, f), 'utf8')));

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  if (e.name === 'node_modules' || e.name === 'tests') return [];
  const p = path.join(dir, e.name);
  return e.isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [];
});

const KW = new Set(['WHERE', 'ON', 'LEFT', 'RIGHT', 'INNER', 'JOIN', 'SET', 'ORDER', 'GROUP', 'LIMIT', 'AND', 'OR', 'USING', 'FOR', 'VALUES', 'HAVING', 'AS', 'CROSS', 'OUTER', 'SELECT', 'FROM', 'UNION', 'OFFSET']);
const problems = new Set();
let checked = 0;

for (const file of walk(path.join(ROOT, 'backend'))) {
  const src = fs.readFileSync(file, 'utf8');
  const strings = [...src.matchAll(/`[^`]*`/g), ...src.matchAll(/'[^'\n]*'/g), ...src.matchAll(/"[^"\n]*"/g)].map((m) => m[0]);
  const sqls = strings.filter((s) => /\b(SELECT\b.*\bFROM|INSERT INTO|UPDATE\s+\w+\s+SET|DELETE FROM)\b/is.test(s));
  const aliasMap = {};
  const add = (k, t) => { (aliasMap[k] = aliasMap[k] || new Set()).add(t); };
  for (const s of sqls) {
    for (const m of s.matchAll(/\b(?:FROM|JOIN)\s+(\w+)(?:\s+(?:AS\s+)?(\w+))?/gi)) {
      const [, t, a] = m;
      if (KW.has(t.toUpperCase()) || !schema[t]) continue;
      add(t, t);
      if (a && !KW.has(a.toUpperCase())) add(a, t);
    }
  }
  const rel = path.relative(ROOT, file);
  for (const s of sqls) {
    checked += 1;
    const flat = s.replace(/\$\{[^}]*\}/g, '');
    const noDup = flat.replace(/ON DUPLICATE KEY UPDATE/gi, '');
    for (const m of noDup.matchAll(/\b(?:FROM|JOIN|INTO|UPDATE)\s+(\w+)/gi)) {
      const t = m[1];
      if (KW.has(t.toUpperCase()) || t === t.toUpperCase() || t === 'schema_migrations') continue;
      if (!schema[t]) problems.add(`${rel}: unknown table "${t}"`);
    }
    for (const m of flat.matchAll(/\b([a-z]{1,4}|[a-z_]+)\.(\w+)\b/g)) {
      const [, a, c] = m;
      if (aliasMap[a] && ![...aliasMap[a]].some((t) => schema[t].has(c)) && !['js', 'json'].includes(c)) {
        problems.add(`${rel}: unknown column ${a}.${c} (alias of ${[...aliasMap[a]].join('/')})`);
      }
    }
    for (const m of flat.matchAll(/INSERT INTO\s+(\w+)\s*\(([^)]*)\)/gi)) {
      if (!schema[m[1]]) continue;
      m[2].split(',').map((x) => x.trim()).filter(Boolean).forEach((c) => { if (!schema[m[1]].has(c)) problems.add(`${rel}: INSERT into ${m[1]} uses unknown column "${c}"`); });
    }
    for (const m of noDup.matchAll(/UPDATE\s+(\w+)\s+SET\s+(.*?)(?:\bWHERE\b|$)/gis)) {
      if (!schema[m[1]]) continue;
      for (const c of m[2].matchAll(/(?:^|,)\s*(\w+)\s*=/g)) if (!schema[m[1]].has(c[1])) problems.add(`${rel}: UPDATE ${m[1]} sets unknown column "${c[1]}"`);
    }
  }
}

console.log(`Schema: ${Object.keys(schema).length} tables. SQL strings checked: ${checked}.`);
if (problems.size) { [...problems].forEach((p) => console.log('PROBLEM', p)); console.log(`\n${problems.size} problem(s) found`); process.exit(1); }
console.log('PASS  every table and column used in the backend SQL exists in the database schema');

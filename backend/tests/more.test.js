process.env.JWT_SECRET = 'x'.repeat(48);
process.env.UPLOAD_DIR = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'uploads-'));
const { P, fakeDb, stubs, req, call, check, done } = require('./harness.js');
const fs = require('fs'); const path = require('path');

// ---------- strict fake of PDFKit: throws on bad arguments, records every text position ----------
const pdfLog = { pages: 1, texts: [], errors: [] };
class FakePDF {
  constructor() { this.page = { width: 595.28, height: 841.89, margins: { top: 48, bottom: 48, left: 48, right: 48 } }; this.h = {}; pdfLog.pages = 1; pdfLog.texts = []; this.size = 12; }
  on(e, f) { this.h[e] = f; return this; }
  registerFont() { return this; }
  num(...a) { a.forEach((n) => { if (typeof n !== 'number' || !Number.isFinite(n)) throw new Error('PDF: bad number ' + n); }); }
  font(f) { if (!['Helvetica', 'Helvetica-Bold', 'Body', 'BodyBold'].includes(f)) throw new Error('PDF: unknown font ' + f); return this; }
  fontSize(n) { this.num(n); this.size = n; return this; }
  fillColor(c) { if (!/^#[0-9a-f]{6}$/i.test(c)) throw new Error('PDF: bad color ' + c); return this; }
  strokeColor(c) { return this.fillColor(c); }
  lineWidth(n) { this.num(n); return this; }
  rect(...a) { this.num(...a); return this; } roundedRect(...a) { this.num(...a); return this; }
  moveTo(...a) { this.num(...a); return this; } lineTo(...a) { this.num(...a); return this; }
  fill(c) { if (c) this.fillColor(c); return this; } stroke() { return this; } dash(n) { this.num(n); return this; } undash() { return this; }
  heightOfString(s, o) { if (typeof s !== 'string') throw new Error('PDF: heightOfString needs a string'); this.num(o.width); if (o.width <= 0) throw new Error('PDF: width <= 0'); return Math.max(1, Math.ceil((s.length * this.size * 0.5) / o.width)) * this.size * 1.2; }
  text(s, x, y, o = {}) {
    if (typeof s !== 'string') throw new Error('PDF: text needs a string, got ' + typeof s);
    this.num(x, y); if (o.width !== undefined) { this.num(o.width); if (o.width <= 0) throw new Error('PDF: width <= 0'); }
    pdfLog.texts.push({ s, x, y, page: pdfLog.pages, h: this.heightOfString(s, { width: o.width || 400 }) }); return this;
  }
  addPage() { pdfLog.pages += 1; return this; }
  end() { setImmediate(() => { this.h.data && this.h.data(Buffer.from('%PDF-1.3 fake')); this.h.end && this.h.end(); }); }
}
stubs.pdfkit = FakePDF;
const sent = [];
stubs.nodemailer = { createTransport: () => ({ sendMail: async (m) => { sent.push(m); } }) };
stubs['socket.io'] = { Server: class {} };
stubs.jsonwebtoken = { sign: (p) => 'T' + Buffer.from(JSON.stringify(p)).toString('base64'), verify: (t) => JSON.parse(Buffer.from(t.slice(1), 'base64').toString()) };
stubs.bcryptjs = { hash: async (p) => 'H:' + p, compare: async (p, h) => h === 'H:' + p };

const today = new Date().toISOString().slice(0, 10);
const sql = (needle) => fakeDb.log.filter((l) => l.sql.includes(needle));

(async () => {
  // =========================================================== PDF layout
  const pdf = require(P + 'services/pdfService.js');
  const receiptData = { id: 42, appointment_date: '2026-11-20', appointment_time: '10:30:00', status: 'Confirmed', reason: 'Fever and cough for three days', patient_name: 'Rahul Sharma', patient_phone: '9876543210', patient_email: 'rahul@example.com', gender: 'Male', date_of_birth: '1995-04-12', doctor_name: 'Dr Asha Roy', specialization: 'Cardiologist', qualification: 'MD, DM', consultation_fee: '800.00', department_name: 'Cardiology' };
  let buf = await pdf.receipt(receiptData);
  check('PDF receipt: builds a buffer without errors', Buffer.isBuffer(buf) && buf.length > 5);
  check('PDF receipt: fits on one page', pdfLog.pages === 1, `pages=${pdfLog.pages}`);
  const bottom = 841.89 - 48;
  check('PDF receipt: all text is inside the page (x, y finite, below the bottom margin never)', pdfLog.texts.every((t) => t.x >= 0 && t.x < 595 && t.y >= 0 && t.y + 0 < bottom + 5), JSON.stringify(pdfLog.texts.filter((t) => t.y >= bottom).slice(0, 2)));
  const all = pdfLog.texts.map((t) => t.s).join('\n');
  check('PDF receipt: contains patient, doctor, date, time, fee and the "not a payment receipt" note', ['Rahul Sharma', 'Dr Asha Roy', '20 Nov 2026', '10:30 AM', 'Rs. 800', 'NOT a payment receipt', 'CP-APT-000042'].every((x) => all.includes(x)), all.slice(0, 200));
  buf = await pdf.receipt({ ...receiptData, patient_name: '\u09B8\u09C1\u09AE\u09A8 \u0997\u09BE\u0999\u09CD\u0997\u09C1\u09B2\u09C0', reason: null, date_of_birth: null, gender: null, patient_phone: null });
  const all2 = pdfLog.texts.map((t) => t.s).join('\n');
  check('PDF receipt: Bengali name does not crash and prints "?" (Latin-only font)', all2.includes('?') && !/[\u0980-\u09FF]/.test(all2));
  check('PDF receipt: missing optional data prints "-" instead of "null"/"undefined"', !/null|undefined/.test(all2));

  const items = (n) => Array.from({ length: n }, (_, i) => ({ medicine_name: `Medicine number ${i + 1} extended release`, dosage: '500 mg', frequency: 'Twice a day after food', duration: '10 days', instructions: i % 2 ? null : 'Take with a full glass of water and avoid dairy products for two hours.' }));
  const rx = (n) => ({ id: 7, appointment_date: '2026-11-20', appointment_time: '09:00:00', patient_name: 'Rahul Sharma', patient_gender: 'Male', patient_dob: '1995-04-12', patient_blood_group: 'B+', doctor_name: 'Dr Asha Roy', specialization: 'Cardiologist', qualification: 'MD', diagnosis: 'Viral fever with throat infection. '.repeat(10), advice: 'Rest, fluids and a light diet. '.repeat(25), follow_up_date: '2026-11-27', items: items(n) });
  await pdf.prescription(rx(2));
  check('PDF prescription (2 medicines): one page', pdfLog.pages === 1, `pages=${pdfLog.pages}`);
  await pdf.prescription(rx(15));
  check('PDF prescription (15 medicines, long texts): breaks onto extra pages', pdfLog.pages >= 2, `pages=${pdfLog.pages}`);
  const bad = pdfLog.texts.filter((t) => t.y + Math.min(t.h, 12) > bottom + 20);
  check('PDF prescription (15 medicines): no text is drawn past the bottom margin', bad.length === 0, JSON.stringify(bad.slice(0, 3)));
  const pageY = {}; pdfLog.texts.forEach((t) => { (pageY[t.page] = pageY[t.page] || []).push(t.y); });
  check('PDF prescription: every medicine name appears', items(15).every((m) => pdfLog.texts.some((t) => t.s === m.medicine_name)));
  check('PDF prescription: "Follow-up" and doctor signature name are printed', pdfLog.texts.some((t) => t.s.startsWith('Follow-up:')) && pdfLog.texts.filter((t) => t.s === 'Dr Asha Roy').length >= 1);
  const sendRes = { h: {}, set(h) { Object.assign(this.h, h); }, send(b) { this.body = b; } };
  pdf.sendPdf(sendRes, 'x.pdf', Buffer.from('%PDF'));
  check('PDF download headers: type, attachment, no-store, nosniff', sendRes.h['Content-Type'] === 'application/pdf' && /attachment; filename="x.pdf"/.test(sendRes.h['Content-Disposition']) && sendRes.h['Cache-Control'] === 'no-store' && sendRes.h['X-Content-Type-Options'] === 'nosniff');

  // =========================================================== notification text
  const ns = require(P + 'services/notificationService.js');
  check('notification time format', ns.fmtTime('00:05:00') === '12:05 AM' && ns.fmtTime('12:00:00') === '12:00 PM' && ns.fmtTime('13:30:00') === '1:30 PM' && ns.fmtTime('09:00:00') === '9:00 AM', [ns.fmtTime('00:05:00'), ns.fmtTime('12:00:00'), ns.fmtTime('13:30:00')].join('|'));
  check('notification date format', ns.fmtDate('2026-11-05') === '5 Nov 2026', ns.fmtDate('2026-11-05'));

  // =========================================================== prescriptions
  const mc = require(P + 'controllers/medicalController.js');
  const doctor = { id: 5, role: 'doctor', doctorId: 3 };
  const patient = { id: 8, role: 'patient', patientId: 4 };
  let status = 'Confirmed'; let existing = []; let apptFound = true;
  const rxRow = { id: 9, appointment_id: 21, patient_id: 4, doctor_id: 3, diagnosis: 'Viral fever', advice: null, follow_up_date: null, created_ts: 1, updated_ts: 1, editable: 1, appointment_date: '2026-11-20', appointment_time: '10:00:00', doctor_name: 'Dr A', qualification: 'MD', specialization: 'GP', department_name: 'General', patient_name: 'Rahul S', patient_gender: 'Male', patient_dob: '1995-01-01', patient_blood_group: 'B+' };
  fakeDb.handler = (s, p) => {
    s = s.replace(/\s+/g, ' ');
    if (/FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN users pu ON pu.id = p.user_id WHERE a.id = \? AND a.doctor_id = \?/.test(s)) return apptFound ? [{ id: 21, patient_id: 4, appointment_date: '2026-11-20', appointment_time: '10:00:00', status, reason: 'x', patient_name: 'Rahul S', gender: 'Male', date_of_birth: '1995-01-01', blood_group: 'B+' }] : [];
    if (/FROM prescriptions WHERE appointment_id = \? FOR UPDATE/.test(s)) return existing;
    if (/^SELECT id FROM prescriptions WHERE appointment_id/.test(s)) return existing.map((e) => ({ id: e.id }));
    if (/^INSERT INTO prescriptions /.test(s)) return { insertId: 9 };
    if (/^UPDATE prescriptions SET/.test(s) || /^DELETE FROM prescription_items/.test(s) || /^INSERT INTO prescription_items/.test(s)) return { affectedRows: 1 };
    if (/FROM prescriptions rx JOIN appointments a/.test(s) && /WHERE rx.id = \?/.test(s) && /du.name AS doctor_name/.test(s)) return [rxRow];
    if (/FROM prescriptions rx JOIN appointments a ON a.id = rx.appointment_id JOIN patients p/.test(s)) return [{ appointment_id: 21, appointment_date: '2026-11-20', appointment_time: '10:00:00', patient_user: 8, doctor_name: 'Dr A' }];
    if (/FROM prescription_items WHERE prescription_id IN/.test(s)) return [{ prescription_id: 9, medicine_name: 'Paracetamol', dosage: '500 mg', frequency: 'Twice', duration: '3 days', instructions: null }];
    if (/FROM prescriptions rx JOIN/.test(s) || /rx\.patient_id = \?/.test(s)) return [rxRow];
    if (/^INSERT INTO notifications/.test(s)) return { insertId: 1 };
    if (/FROM notifications WHERE id/.test(s)) return [{ id: 1 }];
    if (/FROM medical_history/.test(s)) return [{ allergies: 'Penicillin', chronic_conditions: null, past_surgeries: null, current_medications: null, notes: null, updated_at: 'x' }];
    if (/^INSERT INTO medical_history/.test(s)) return { affectedRows: 1 };
    throw new Error('UNMOCKED: ' + s.slice(0, 100));
  };
  const body = { diagnosis: 'Viral fever', advice: 'Rest', follow_up_date: '2026-12-01', items: [{ medicine_name: 'Paracetamol', dosage: '500 mg', frequency: 'Twice a day', duration: '3 days', instructions: 'After food' }] };
  const save = (b, user = doctor) => call(mc.savePrescription, req({ user, params: { id: '21' }, body: b }));

  fakeDb.log.length = 0;
  let r = await save(body);
  check('prescription: valid -> 201 and returns items', r.status === 201 && r.body.prescription.items.length === 1, r.error?.stack || JSON.stringify(r.body));
  const bulk = sql('INSERT INTO prescription_items')[0];
  check('prescription: medicines inserted in ONE bulk insert, each row has 7 values ending with the prescription id', bulk && Array.isArray(bulk.params[0]) && bulk.params[0][0].length === 7 && bulk.params[0][0][6] === 9 && bulk.params[0][0][5] === 0, JSON.stringify(bulk?.params));
  check('prescription: done inside a transaction and the patient is notified', sql('COMMIT').length === 1 && sql('INSERT INTO notifications').length === 1 && sql('INSERT INTO notifications')[0].params[3].includes('added your prescription'), JSON.stringify(sql('INSERT INTO notifications')[0]?.params));
  for (const [label, b] of [['no medicines', { ...body, items: [] }], ['items not a list', { ...body, items: 'x' }], ['16 medicines', { ...body, items: Array(16).fill(body.items[0]) }], ['blank diagnosis', { ...body, diagnosis: '  ' }], ['2-letter diagnosis', { ...body, diagnosis: 'ab' }], ['diagnosis is a number', { ...body, diagnosis: 12345 }], ['501-char diagnosis', { ...body, diagnosis: 'x'.repeat(501) }], ['missing dosage', { ...body, items: [{ ...body.items[0], dosage: '' }] }], ['missing frequency', { ...body, items: [{ ...body.items[0], frequency: undefined }] }], ['201-char instructions', { ...body, items: [{ ...body.items[0], instructions: 'x'.repeat(201) }] }], ['medicine item is null', { ...body, items: [null] }], ['follow-up before the visit', { ...body, follow_up_date: '2026-11-01' }], ['follow-up not a date', { ...body, follow_up_date: 'soon' }], ['1001-char advice', { ...body, advice: 'x'.repeat(1001) }]]) {
    r = await save(b);
    check(`prescription validation: ${label} -> 400`, r.status === 400, `status ${r.status} ${r.error?.message}`);
  }
  status = 'Pending'; r = await save(body); check('prescription: Pending appointment -> 400', r.status === 400);
  status = 'Cancelled'; r = await save(body); check('prescription: Cancelled appointment -> 400', r.status === 400);
  status = 'Completed'; r = await save(body); check('prescription: Completed appointment is allowed', r.status === 201);
  apptFound = false; r = await save(body); check("prescription: someone else's / unknown appointment -> 404", r.status === 404); apptFound = true;
  existing = [{ id: 9, editable: 1 }]; fakeDb.log.length = 0;
  r = await save(body);
  check('prescription: editing within the window -> 200 "updated", old items deleted first', r.status === 200 && /updated/i.test(r.body.message) && sql('DELETE FROM prescription_items').length === 1 && sql('UPDATE prescriptions SET').length === 1, r.error?.message);
  existing = [{ id: 9, editable: 0 }]; fakeDb.log.length = 0;
  r = await save(body);
  check('prescription: after the window -> 403 locked, and rolled back with nothing changed', r.status === 403 && sql('ROLLBACK').length === 1 && sql('UPDATE prescriptions SET').length === 0 && sql('DELETE FROM prescription_items').length === 0, `status ${r.status}`);
  existing = [];

  r = await call(mc.getPrescription, req({ user: patient, params: { id: '9' } }));
  check('prescription: the owning patient can open it, editable=false', r.status === 200 && r.body.prescription.editable === false);
  r = await call(mc.getPrescription, req({ user: { ...patient, patientId: 99 }, params: { id: '9' } }));
  check('prescription: another patient gets 404 (existence not revealed)', r.status === 404);
  r = await call(mc.getPrescription, req({ user: doctor, params: { id: '9' } }));
  check('prescription: the authoring doctor can open it, editable=true inside the window', r.status === 200 && r.body.prescription.editable === true);
  r = await call(mc.getPrescription, req({ user: { ...doctor, doctorId: 77 }, params: { id: '9' } }));
  check('prescription: a different doctor gets 404', r.status === 404);
  r = await call(mc.getPrescription, req({ user: patient, params: { id: 'abc' } }));
  check('prescription: bad id -> 400', r.status === 400);
  r = await call(mc.prescriptionPdf, req({ user: patient, params: { id: '9' } }));
  check('prescription PDF: owner gets a PDF, filename uses a padded id', r.status === 200 && r.headers['Content-Disposition'].includes('prescription-RX-000009.pdf'), r.error?.stack);
  r = await call(mc.prescriptionPdf, req({ user: { ...patient, patientId: 99 }, params: { id: '9' } }));
  check('prescription PDF: another patient -> 404', r.status === 404);

  fakeDb.log.length = 0;
  r = await call(mc.putMyHistory, req({ user: patient, body: { allergies: ' Penicillin ', notes: '' } }));
  const hp = sql('INSERT INTO medical_history')[0];
  check('history: saved, values trimmed, empty text stored as NULL, only own patient id used', r.status === 200 && hp.params[0] === 4 && hp.params[1] === 'Penicillin' && hp.params[5] === null, JSON.stringify(hp?.params));
  r = await call(mc.putMyHistory, req({ user: patient, body: { allergies: 'x'.repeat(1001) } }));
  check('history: 1001 characters -> 400', r.status === 400);
  r = await call(mc.putMyHistory, req({ user: patient, body: { allergies: { $ne: 1 } } }));
  check('history: an object instead of text -> 400', r.status === 400);

  // =========================================================== reviews
  const rc = require(P + 'controllers/reviewController.js');
  let apptStatus = 'Completed'; let hasReview = false; let apptRow = true;
  fakeDb.handler = (s, p) => {
    s = s.replace(/\s+/g, ' ');
    if (/^SELECT id, doctor_id, status FROM appointments WHERE id = \? AND patient_id = \?/.test(s)) return apptRow ? [{ id: 21, doctor_id: 3, status: apptStatus }] : [];
    if (/^SELECT id FROM reviews WHERE appointment_id/.test(s)) return hasReview ? [{ id: 5 }] : [];
    if (/^INSERT INTO reviews/.test(s)) return { insertId: 5 };
    if (/^UPDATE reviews SET rating/.test(s)) return { affectedRows: 1 };
    if (/FROM reviews r JOIN doctors d/.test(s)) return [{ appointment_id: 21, rating: 5, doctor_user: 5 }];
    if (/^INSERT INTO notifications/.test(s)) return { insertId: 1 };
    if (/FROM notifications WHERE id/.test(s)) return [{ id: 1 }];
    if (/^SELECT id, rating, comment, is_hidden FROM reviews/.test(s)) return hasReview ? [{ id: 5, rating: 4, comment: 'ok', is_hidden: 0 }] : [];
    if (/^SELECT id FROM doctors WHERE id = \? AND is_active = 1/.test(s)) return [{ id: 3 }];
    if (/COUNT\(\*\) AS n, AVG\(rating\) AS avg/.test(s)) return [{ n: 4, avg: '4.25' }];
    if (/GROUP BY rating/.test(s)) return [{ rating: 5, n: 2 }, { rating: 4, n: 1 }, { rating: 3, n: 1 }];
    if (/FROM reviews r JOIN patients p ON p.id = r.patient_id JOIN users u/.test(s)) return [{ rating: 5, comment: 'Great', ts: '1700000000', patient_name: 'Rahul Sharma' }, { rating: 4, comment: null, ts: 1700000100, patient_name: 'Madonna' }, { rating: 3, comment: 'ok', ts: 1700000200, patient_name: 'Anil Kumar Das' }];
    if (/^SELECT id FROM reviews WHERE id = \?/.test(s)) return [{ id: 5 }];
    if (/^UPDATE reviews SET is_hidden/.test(s)) return { affectedRows: 1 };
    throw new Error('UNMOCKED: ' + s.slice(0, 100));
  };
  const rv = (b, user = patient) => call(rc.save, req({ user, params: { id: '21' }, body: b }));
  r = await rv({ rating: 5, comment: 'Great' });
  check('review: new review -> 201 and the doctor is notified', r.status === 201 && sql('INSERT INTO notifications').length >= 1, r.error?.stack);
  for (const bad of [0, 6, 'abc', 2.5, null, undefined, '', [], {}, NaN]) { r = await rv({ rating: bad }); check(`review: rating ${JSON.stringify(bad)} -> 400`, r.status === 400, `status ${r.status}`); }
  r = await rv({ rating: '4' }); check('review: rating "4" as text is accepted as 4', r.status === 201 || r.status === 200);
  r = await rv({ rating: 5, comment: 'x'.repeat(1001) }); check('review: comment over 1000 -> 400', r.status === 400);
  r = await rv({ rating: 5, comment: 42 }); check('review: non-text comment -> 400', r.status === 400);
  hasReview = true; r = await rv({ rating: 3 }); check('review: second submission edits the same review (200, UPDATE not INSERT)', r.status === 200 && /updated/i.test(r.body.message)); hasReview = false;
  apptStatus = 'Confirmed'; r = await rv({ rating: 5 }); check('review: visit not completed -> 400', r.status === 400); apptStatus = 'Completed';
  apptRow = false; r = await rv({ rating: 5 }); check("review: someone else's appointment -> 404", r.status === 404); apptRow = true;
  r = await call(rc.forDoctor, req({ params: { doctorId: '3' }, query: {} }));
  check('public reviews: average rounded to 1 decimal, count, distribution filled for 1-5', r.status === 200 && r.body.summary.count === 4 && r.body.summary.average === 4.3 && r.body.summary.distribution[5] === 2 && r.body.summary.distribution[1] === 0, JSON.stringify(r.body?.summary));
  check('public reviews: names masked ("Rahul S.", "Madonna", "Anil D.")', r.body.reviews.map((x) => x.patient).join() === 'Rahul S.,Madonna,Anil D.', r.body.reviews.map((x) => x.patient).join());
  check('public reviews: timestamps are numbers, no emails/ids leaked', r.body.reviews.every((x) => typeof x.ts === 'number' && Object.keys(x).sort().join() === 'comment,patient,rating,ts'));
  r = await call(rc.adminSetVisibility, req({ user: { role: 'admin' }, params: { id: '5' }, body: { hidden: 'yes' } }));
  check('admin moderation: "yes" instead of true/false -> 400', r.status === 400);
  r = await call(rc.adminSetVisibility, req({ user: { role: 'admin' }, params: { id: '5' }, body: { hidden: true } }));
  check('admin moderation: hide -> 200', r.status === 200 && sql('SET is_hidden = ?').pop().params[0] === 1);

  // =========================================================== profile photo upload (REAL files on disk)
  const pc = require(P + 'controllers/profileController.js');
  fakeDb.handler = () => ({ affectedRows: 1 });
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20)]);
  const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(8)]);
  const up = (file, user = { ...patient, profile_photo: null }) => call(pc.uploadPhoto, req({ user, file }));
  r = await up({ buffer: PNG });
  const dir = path.join(process.env.UPLOAD_DIR, 'profile');
  check('photo: valid PNG is saved to disk with a random name and .png extension', r.status === 200 && fs.readdirSync(dir).length === 1 && /^u8-[0-9a-f]{24}\.png$/.test(fs.readdirSync(dir)[0]), JSON.stringify(fs.existsSync(dir) && fs.readdirSync(dir)) + r.error?.message);
  check('photo: response has a URL and the DB was updated for the logged-in user only', /\/uploads\/profile\/u8-/.test(r.body.photo_url) && sql('UPDATE users SET profile_photo = ?').pop().params[1] === 8);
  const first = fs.readdirSync(dir)[0];
  r = await up({ buffer: JPG }, { ...patient, profile_photo: first });
  await new Promise((res) => setTimeout(res, 100)); // old file is removed in the background after the response
  check('photo: replacing deletes the previous file and keeps exactly one', r.status === 200 && fs.readdirSync(dir).length === 1 && !fs.readdirSync(dir).includes(first) && fs.readdirSync(dir)[0].endsWith('.jpg'), JSON.stringify(fs.readdirSync(dir)));
  r = await up({ buffer: WEBP }, { ...patient, profile_photo: fs.readdirSync(dir)[0] }); // the DB remembers the current photo, as in real use
  await new Promise((res) => setTimeout(res, 100));
  check('photo: WebP is accepted and replaces the JPG (one file left)', r.status === 200 && fs.readdirSync(dir).length === 1 && fs.readdirSync(dir)[0].endsWith('.webp'));
  r = await up({ buffer: Buffer.from('this is plain text pretending to be an image') }); check('photo: text file is rejected (magic bytes)', r.status === 400);
  r = await up({ buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>') }); check('photo: SVG with a script is rejected', r.status === 400);
  r = await up({ buffer: Buffer.from('GIF89a......') }); check('photo: GIF is rejected', r.status === 400);
  r = await up({ buffer: Buffer.alloc(5) }); check('photo: tiny buffer is rejected', r.status === 400);
  r = await up(undefined); check('photo: no file -> 400', r.status === 400);
  const before = fs.readdirSync(dir).length;
  await up({ buffer: Buffer.from('nope') }); check('photo: rejected uploads leave no file behind', fs.readdirSync(dir).length === before);
  r = await call(pc.removePhoto, req({ user: { ...patient, profile_photo: fs.readdirSync(dir)[0] } }));
  await new Promise((res) => setTimeout(res, 100));
  check('photo: removing deletes the file and clears the DB column', r.status === 200 && fs.readdirSync(dir).length === 0 && sql('profile_photo = NULL').length >= 1);
  const { photoUrl } = require(P + 'utils/photoUrl.js');
  process.env.API_PUBLIC_URL = 'https://api.example.com/';
  check('photoUrl: local file -> absolute URL, https URL unchanged, null stays null, odd characters encoded', photoUrl('a b.png') === 'https://api.example.com/uploads/profile/a%20b.png' && photoUrl('https://res.cloudinary.com/x.jpg') === 'https://res.cloudinary.com/x.jpg' && photoUrl(null) === null);

  fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true });
  done();
})().catch((e) => { console.error('CRASH', e); process.exit(2); });

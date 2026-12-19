// Builds the downloadable PDFs (booking confirmation, prescription) with PDFKit.
// The PDF is built fully in memory first, so a problem produces a clean 500 error instead of a half-sent file.
const fs = require('fs');
const PDFDocument = require('pdfkit');
const { fmtDate, fmtTime } = require('./notificationService');

const hospital = () => ({
  name: process.env.HOSPITAL_NAME || 'CarePoint Hospital',
  tagline: process.env.HOSPITAL_TAGLINE || 'Caring for you, every step of the way',
  address: process.env.HOSPITAL_ADDRESS || '24 Park Street, Kolkata, West Bengal 700016',
  phone: process.env.HOSPITAL_PHONE || '+91 33 4000 1234',
  tz: process.env.HOSPITAL_TIMEZONE || 'Asia/Kolkata',
});

const BLUE = '#124e87';
const INK = '#0b2a4a';
const TEXT = '#1b2b3a';
const MUTED = '#5d7186';
const LINE = '#d6e2ef';
const SKY = '#eef5fc';

// PDFKit's built-in fonts only contain Latin characters (no Bengali/Hindi/emoji, no rupee sign).
// By default other characters become "?". To print other scripts, set PDF_FONT_PATH to a Unicode .ttf file.
function setupFonts(doc) {
  const reg = process.env.PDF_FONT_PATH;
  if (reg && fs.existsSync(reg)) {
    const bold = process.env.PDF_FONT_BOLD_PATH;
    doc.registerFont('Body', reg);
    doc.registerFont('BodyBold', bold && fs.existsSync(bold) ? bold : reg);
    return { regular: 'Body', bold: 'BodyBold', custom: true };
  }
  return { regular: 'Helvetica', bold: 'Helvetica-Bold', custom: false };
}

const safe = (value, f) => {
  const t = value === null || value === undefined ? '' : String(value);
  return f.custom ? t : t.replace(/[^\n\x20-\x7E\xA0-\xFF]/g, '?');
};

const ageOf = (dob) => {
  if (!dob) return null;
  const [y, m, d] = String(dob).slice(0, 10).split('-').map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age;
};

const money = (n) => `Rs. ${Number(n || 0).toLocaleString('en-IN')}`;
const pad = (n, len = 6) => String(n).padStart(len, '0');

// ---- drawing helpers. Every helper takes an explicit position and returns the next free y. ----
const geometry = (doc) => {
  const x = doc.page.margins.left;
  return { x, w: doc.page.width - x - doc.page.margins.right };
};

const para = (doc, f, text, x, y, w, { size = 10, bold = false, color = TEXT } = {}) => {
  const t = safe(text, f);
  doc.font(bold ? f.bold : f.regular).fontSize(size).fillColor(color);
  const h = doc.heightOfString(t, { width: w });
  let top = y;
  // long text near the bottom of a page continues on a new page instead of being cut
  if (top + h > doc.page.height - doc.page.margins.bottom && top > doc.page.margins.top + 20) {
    doc.addPage();
    top = doc.page.margins.top;
  }
  doc.text(t, x, top, { width: w });
  return top + h + 3;
};

const ensure = (doc, y, need) => {
  if (y + need > doc.page.height - doc.page.margins.bottom - 10) {
    doc.addPage();
    return doc.page.margins.top;
  }
  return y;
};

function header(doc, f, title, ref) {
  const h = hospital();
  const { x, w } = geometry(doc);
  doc.rect(0, 0, doc.page.width, 92).fill(BLUE);
  para(doc, f, h.name, x, 24, w, { size: 21, bold: true, color: '#ffffff' });
  para(doc, f, h.tagline, x, 52, w, { size: 9, color: '#dbe9f7' });
  para(doc, f, `${h.address}   |   ${h.phone}`, x, 66, w, { size: 9, color: '#dbe9f7' });
  let y = 112;
  y = para(doc, f, title, x, y, w * 0.6, { size: 17, bold: true, color: INK });
  const issued = new Date().toLocaleString('en-GB', { timeZone: h.tz, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  para(doc, f, `Reference: ${ref}\nIssued: ${issued}`, x + w * 0.6, 114, w * 0.4, { size: 9, color: MUTED });
  y = Math.max(y, 150);
  doc.moveTo(x, y).lineTo(x + w, y).lineWidth(1).strokeColor(LINE).stroke();
  return y + 12;
}

// A label above a value; returns the next y.
const field = (doc, f, label, value, x, y, w) => {
  let ny = para(doc, f, label.toUpperCase(), x, y, w, { size: 7.5, color: MUTED });
  ny = para(doc, f, value || '-', x, ny - 1, w, { size: 10.5, bold: true });
  return ny + 4;
};

function footer(doc, f, text, y) {
  const { x, w } = geometry(doc);
  y = ensure(doc, y + 8, 50);
  doc.moveTo(x, y).lineTo(x + w, y).dash(3, { space: 3 }).lineWidth(0.7).strokeColor(LINE).stroke().undash();
  return para(doc, f, text, x, y + 8, w, { size: 8, color: MUTED });
}

function build(title, author, draw) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: title, Author: author } });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    try {
      draw(doc, setupFonts(doc));
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

// =====================================================================  booking confirmation
// a: row from documentController (appointment + patient + doctor + department)
function receipt(a) {
  const h = hospital();
  const ref = `CP-APT-${pad(a.id)}`;
  return build(`Appointment confirmation ${ref}`, h.name, (doc, f) => {
    const { x, w } = geometry(doc);
    let y = header(doc, f, 'Appointment Confirmation', ref);
    const status = { Pending: 'Waiting for the doctor to confirm', Confirmed: 'Confirmed', Completed: 'Visit completed' }[a.status] || a.status;

    doc.roundedRect(x, y, w, 52, 6).fill(SKY);
    para(doc, f, 'APPOINTMENT', x + 14, y + 10, w / 2, { size: 7.5, color: MUTED });
    para(doc, f, `${fmtDate(a.appointment_date)}  at  ${fmtTime(a.appointment_time)}`, x + 14, y + 22, w - 28, { size: 15, bold: true, color: BLUE });
    para(doc, f, `Status: ${status}`, x + w / 2 + 20, y + 10, w / 2 - 34, { size: 9.5, bold: true, color: INK });
    y += 70;

    const col = (w - 20) / 2;
    const age = ageOf(a.date_of_birth);
    let ly = y; let ry = y;
    ly = para(doc, f, 'Patient', x, ly, col, { size: 12, bold: true, color: INK });
    ly = field(doc, f, 'Name', a.patient_name, x, ly, col);
    ly = field(doc, f, 'Age / Gender', [age != null && `${age} years`, a.gender].filter(Boolean).join(', '), x, ly, col);
    ly = field(doc, f, 'Phone', a.patient_phone, x, ly, col);
    ly = field(doc, f, 'Email', a.patient_email, x, ly, col);

    ry = para(doc, f, 'Doctor', x + col + 20, ry, col, { size: 12, bold: true, color: INK });
    ry = field(doc, f, 'Name', a.doctor_name, x + col + 20, ry, col);
    ry = field(doc, f, 'Speciality', a.specialization, x + col + 20, ry, col);
    ry = field(doc, f, 'Qualification', a.qualification, x + col + 20, ry, col);
    ry = field(doc, f, 'Department', a.department_name, x + col + 20, ry, col);

    y = Math.max(ly, ry) + 6;
    y = ensure(doc, y, 90);
    y = field(doc, f, 'Reason for visit', a.reason || 'Not specified', x, y, w);
    y = field(doc, f, 'Consultation fee', `${money(a.consultation_fee)}  (payable at the hospital)`, x, y, w);

    y = ensure(doc, y + 6, 110);
    doc.roundedRect(x, y, w, 88, 6).lineWidth(1).strokeColor(LINE).stroke();
    para(doc, f, 'Before your visit', x + 14, y + 10, w - 28, { size: 10.5, bold: true, color: INK });
    para(doc, f,
      '- Please arrive 10 minutes before your appointment time.\n- Carry a photo ID and any previous medical reports.\n- To cancel or check the status, log in to your patient dashboard.',
      x + 14, y + 28, w - 28, { size: 9.5 });
    y += 100;

    footer(doc, f, 'This is an appointment confirmation, NOT a payment receipt. No payment has been taken online. This document was generated electronically and does not need a signature.', y);
  });
}

// =====================================================================  prescription
// rx: object returned by medicalController.loadPrescription (includes items)
function prescription(rx) {
  const h = hospital();
  const ref = `CP-RX-${pad(rx.id)}`;
  return build(`Prescription ${ref}`, h.name, (doc, f) => {
    const { x, w } = geometry(doc);
    let y = header(doc, f, 'Prescription', ref);

    const col = (w - 20) / 2;
    const age = ageOf(rx.patient_dob);
    let ly = y; let ry = y;
    ly = field(doc, f, 'Patient', rx.patient_name, x, ly, col);
    ly = field(doc, f, 'Age / Gender / Blood group', [age != null && `${age} yrs`, rx.patient_gender, rx.patient_blood_group].filter(Boolean).join('  |  '), x, ly, col);
    ry = field(doc, f, 'Doctor', rx.doctor_name, x + col + 20, ry, col);
    ry = field(doc, f, 'Speciality / Qualification', [rx.specialization, rx.qualification].filter(Boolean).join('  |  '), x + col + 20, ry, col);
    y = Math.max(ly, ry);
    y = field(doc, f, 'Date of visit', `${fmtDate(rx.appointment_date)}, ${fmtTime(rx.appointment_time)}`, x, y, w);

    y = ensure(doc, y + 4, 60);
    y = para(doc, f, 'Diagnosis', x, y, w, { size: 12, bold: true, color: INK });
    y = para(doc, f, rx.diagnosis, x, y, w, { size: 10.5 }) + 8;

    // medicines table
    const cols = [
      ['#', 20], ['Medicine', 128], ['Dosage', 66], ['How often', 86], ['Duration', 66], ['Instructions', w - 366],
    ];
    const drawHead = (yy) => {
      doc.rect(x, yy, w, 20).fill(BLUE);
      let cx = x;
      cols.forEach(([label, cw]) => { para(doc, f, label, cx + 5, yy + 6, cw - 8, { size: 8.5, bold: true, color: '#ffffff' }); cx += cw; });
      return yy + 20;
    };
    y = ensure(doc, y, 70);
    y = para(doc, f, 'Medicines', x, y, w, { size: 12, bold: true, color: INK });
    y = drawHead(y + 2);
    rx.items.forEach((m, i) => {
      const cells = [String(i + 1), m.medicine_name, m.dosage, m.frequency, m.duration, m.instructions || '-'];
      doc.font(f.regular).fontSize(9.5);
      const rowH = Math.max(...cells.map((c, n) => doc.heightOfString(safe(c, f), { width: cols[n][1] - 8 }))) + 10;
      if (y + rowH > doc.page.height - doc.page.margins.bottom - 20) { doc.addPage(); y = drawHead(doc.page.margins.top); }
      if (i % 2 === 1) doc.rect(x, y, w, rowH).fill(SKY);
      let cx = x;
      cells.forEach((c, n) => { para(doc, f, c, cx + 5, y + 5, cols[n][1] - 8, { size: 9.5, bold: n === 1 }); cx += cols[n][1]; });
      y += rowH;
    });
    doc.moveTo(x, y).lineTo(x + w, y).lineWidth(0.7).strokeColor(LINE).stroke();
    y += 12;

    if (rx.advice) {
      y = ensure(doc, y, 60);
      y = para(doc, f, 'Advice', x, y, w, { size: 12, bold: true, color: INK });
      y = para(doc, f, rx.advice, x, y, w, { size: 10.5 }) + 6;
    }
    if (rx.follow_up_date) {
      y = ensure(doc, y, 30);
      y = para(doc, f, `Follow-up: ${fmtDate(rx.follow_up_date)}`, x, y, w, { size: 10.5, bold: true }) + 6;
    }

    y = ensure(doc, y + 20, 70);
    doc.moveTo(x + w - 190, y + 28).lineTo(x + w, y + 28).lineWidth(0.8).strokeColor(MUTED).stroke();
    para(doc, f, rx.doctor_name, x + w - 190, y + 33, 190, { size: 9.5, bold: true });
    y += 62;

    footer(doc, f, 'Issued electronically by the hospital. Take medicines exactly as prescribed and ask your doctor or pharmacist if you are unsure. In an emergency, go to the nearest emergency department.', y);
  });
}

// Sends a finished PDF to the browser as a download.
function sendPdf(res, filename, buffer) {
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.send(buffer);
}

module.exports = { receipt, prescription, sendPdf, pad };

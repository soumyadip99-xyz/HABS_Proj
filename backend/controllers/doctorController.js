const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validators');
const { attachPhoto } = require('../utils/photoUrl');
const { todayStr } = require('../utils/dates');
const availability = require('../services/availabilityService');

// Only fields that are safe to show publicly (no email / phone).
const PUBLIC_SELECT = `
  SELECT d.id, u.name, d.qualification, d.specialization, d.experience_years, d.consultation_fee,
         d.slot_duration_minutes, d.bio, d.photo_url, u.profile_photo, d.department_id, dep.name AS department_name,
         (SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.doctor_id = d.id AND r.is_hidden = 0) AS rating_avg,
         (SELECT COUNT(*) FROM reviews r WHERE r.doctor_id = d.id AND r.is_hidden = 0) AS rating_count
  FROM doctors d
  JOIN users u ON u.id = d.user_id
  JOIN departments dep ON dep.id = d.department_id`;

const getSchedule = async (doctorId) => {
  const [rows] = await db.query(
    'SELECT day_of_week, start_time, end_time FROM doctor_schedules WHERE doctor_id = ? AND is_active = 1 ORDER BY day_of_week',
    [doctorId]
  );
  return rows;
};

// ---------------------------------------------------------------- search helpers
const SORTS = ['relevance', 'experience', 'fee_low', 'fee_high', 'rating', 'name', 'soonest'];
const MAX_CANDIDATES = 300; // a hospital website has tens of doctors; this keeps the in-memory sort/filter safe

// "%" and "_" typed by the user must be plain characters, not wildcards ("!" is the escape character below)
const escapeLike = (str) => str.replace(/[!%_]/g, '!$&');

const number = (value, label, { min, max }) => {
  if (value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw new ApiError(400, `${label} is not valid`);
  return n;
};

// query-string values can be missing, arrays (?a=1&a=2) or text: only accept text
const text = (value) => (typeof value === 'string' ? value.trim() : '');

const clean = (r) => ({
  ...r,
  consultation_fee: Number(r.consultation_fee),
  rating_avg: r.rating_avg === null || r.rating_avg === undefined ? null : Number(r.rating_avg),
  rating_count: Number(r.rating_count),
});

// GET /api/doctors   (public)
//   search        name, specialization or department (partial match)
//   department_id, specialization
//   max_fee, min_experience, min_rating (0-5)
//   available_on  YYYY-MM-DD - only doctors who still have a free slot that day
//   sort          relevance | experience | fee_low | fee_high | rating | name | soonest
//   page, limit   pagination (default 9 per page, max 50).  With NEITHER given, everyone is returned (older screens rely on this).
exports.list = asyncHandler(async (req, res) => {
  const q = req.query;
  const where = ['d.is_active = 1', 'u.is_active = 1', 'dep.is_active = 1'];
  const params = [];

  const search = text(q.search);
  if (search.length > 100) throw new ApiError(400, 'Search text is too long');
  if (search) {
    const like = `%${escapeLike(search)}%`;
    where.push("(u.name LIKE ? ESCAPE '!' OR d.specialization LIKE ? ESCAPE '!' OR dep.name LIKE ? ESCAPE '!')");
    params.push(like, like, like);
  }
  if (q.department_id) { where.push('d.department_id = ?'); params.push(v.toId(q.department_id, 'department_id')); }
  const spec = text(q.specialization);
  if (spec) { where.push('d.specialization = ?'); params.push(spec); }

  const maxFee = number(q.max_fee, 'Maximum fee', { min: 0, max: 1000000 });
  if (maxFee !== null) { where.push('d.consultation_fee <= ?'); params.push(maxFee); }
  const minExp = number(q.min_experience, 'Minimum experience', { min: 0, max: 80 });
  if (minExp !== null) { where.push('d.experience_years >= ?'); params.push(minExp); }
  const minRating = number(q.min_rating, 'Minimum rating', { min: 0, max: 5 });

  const availableOn = text(q.available_on) || null;
  if (availableOn) {
    if (!v.isValidDate(availableOn)) throw new ApiError(400, 'Please choose a valid date');
    if (availableOn < todayStr()) throw new ApiError(400, 'Please choose today or a later date');
  }
  const sort = text(q.sort) || 'relevance';
  if (!SORTS.includes(sort)) throw new ApiError(400, 'Unknown sort option');

  const legacy = q.page === undefined && q.limit === undefined;
  const limit = legacy ? MAX_CANDIDATES : Math.min(Math.max(parseInt(q.limit, 10) || 9, 1), 50);
  const page = Math.max(parseInt(q.page, 10) || 1, 1);

  const [rows] = await db.query(`${PUBLIC_SELECT} WHERE ${where.join(' AND ')} LIMIT ${MAX_CANDIDATES}`, params);
  let list = rows.map(attachPhoto).map(clean);

  if (minRating) list = list.filter((d) => d.rating_avg !== null && d.rating_avg >= minRating);

  if (availableOn && list.length) {
    const free = await availability.freeOnDate(db, list.map((d) => d.id), availableOn);
    list = list.filter((d) => free.get(d.id) > 0);
  }

  // "next available" is needed for every doctor when sorting by it, otherwise only for the doctors on the shown page
  let next = null;
  if (sort === 'soonest' && list.length) {
    next = await availability.nextAvailable(db, list.map((d) => d.id));
    list.forEach((d) => { d.next_available = next.get(d.id); });
  }

  // relevance: matches in the name beat matches in the specialization, which beat the department
  const score = (d) => {
    if (!search) return 0;
    const s = search.toLowerCase();
    const name = d.name.toLowerCase();
    if (name.startsWith(s)) return 4;
    if (name.includes(s)) return 3;
    if (String(d.specialization).toLowerCase().includes(s)) return 2;
    return 1;
  };
  const byName = (a, b) => a.name.localeCompare(b.name);
  const byExp = (a, b) => b.experience_years - a.experience_years;
  const nextKey = (d) => (d.next_available ? `${d.next_available.date} ${d.next_available.time}` : '9999');
  const comparators = {
    relevance: (a, b) => score(b) - score(a) || byExp(a, b) || byName(a, b),
    experience: (a, b) => byExp(a, b) || byName(a, b),
    fee_low: (a, b) => a.consultation_fee - b.consultation_fee || byName(a, b),
    fee_high: (a, b) => b.consultation_fee - a.consultation_fee || byName(a, b),
    rating: (a, b) => (b.rating_avg ?? -1) - (a.rating_avg ?? -1) || b.rating_count - a.rating_count || byName(a, b),
    name: byName,
    soonest: (a, b) => nextKey(a).localeCompare(nextKey(b)) || byExp(a, b) || byName(a, b),
  };
  list.sort(comparators[sort]);

  const total = list.length;
  const pageRows = legacy ? list : list.slice((page - 1) * limit, page * limit);
  if (!next && pageRows.length) {
    const n = await availability.nextAvailable(db, pageRows.map((d) => d.id));
    pageRows.forEach((d) => { d.next_available = n.get(d.id); });
  }
  res.json({
    doctors: pageRows,
    pagination: { page: legacy ? 1 : page, limit: legacy ? total : limit, total, pages: legacy ? 1 : Math.max(1, Math.ceil(total / limit)) },
  });
});

// GET /api/doctors/filters   (public) - choices for the filter drop-downs
exports.filters = asyncHandler(async (req, res) => {
  const [departments] = await db.query('SELECT id, name FROM departments WHERE is_active = 1 ORDER BY name');
  const [specs] = await db.query(
    `SELECT DISTINCT d.specialization FROM doctors d JOIN users u ON u.id = d.user_id JOIN departments dep ON dep.id = d.department_id
     WHERE d.is_active = 1 AND u.is_active = 1 AND dep.is_active = 1 ORDER BY d.specialization`
  );
  const [[fee]] = await db.query(
    `SELECT MIN(d.consultation_fee) AS min_fee, MAX(d.consultation_fee) AS max_fee FROM doctors d
     JOIN users u ON u.id = d.user_id WHERE d.is_active = 1 AND u.is_active = 1`
  );
  res.json({
    departments,
    specializations: specs.map((r) => r.specialization),
    fee: { min: fee.min_fee === null ? 0 : Number(fee.min_fee), max: fee.max_fee === null ? 0 : Number(fee.max_fee) },
  });
});

exports.getOne = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.id);
  const [rows] = await db.query(`${PUBLIC_SELECT} WHERE d.id = ? AND d.is_active = 1 AND u.is_active = 1`, [id]);
  if (!rows.length) throw new ApiError(404, 'Doctor not found');
  const next = await availability.nextAvailable(db, [id]);
  res.json({ doctor: { ...attachPhoto(rows[0]), next_available: next.get(id) }, schedule: await getSchedule(id) });
});

// GET /api/doctors/me   (doctor) - the logged-in doctor's own profile + weekly schedule
exports.me = asyncHandler(async (req, res) => {
  const [rows] = await db.query(
    `SELECT d.id, u.name, u.email, u.phone, d.qualification, d.specialization, d.experience_years,
            d.consultation_fee, d.slot_duration_minutes, d.bio, d.photo_url, u.profile_photo, d.department_id, dep.name AS department_name,
            (SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.doctor_id = d.id AND r.is_hidden = 0) AS rating_avg,
            (SELECT COUNT(*) FROM reviews r WHERE r.doctor_id = d.id AND r.is_hidden = 0) AS rating_count
     FROM doctors d JOIN users u ON u.id = d.user_id JOIN departments dep ON dep.id = d.department_id
     WHERE d.id = ?`,
    [req.user.doctorId]
  );
  if (!rows.length) throw new ApiError(404, 'Doctor profile not found');
  res.json({ doctor: attachPhoto(clean(rows[0])), schedule: await getSchedule(req.user.doctorId) });
});

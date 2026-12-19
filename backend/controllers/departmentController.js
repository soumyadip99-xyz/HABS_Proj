const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validators');

// GET /api/departments  (public)
exports.list = asyncHandler(async (req, res) => {
  const [rows] = await db.query(
    `SELECT dep.id, dep.name, dep.description, dep.icon,
            (SELECT COUNT(*) FROM doctors d WHERE d.department_id = dep.id AND d.is_active = 1) AS doctor_count
     FROM departments dep WHERE dep.is_active = 1 ORDER BY dep.name`
  );
  res.json({ departments: rows });
});

// GET /api/admin/departments  (admin: includes inactive)
exports.listAll = asyncHandler(async (req, res) => {
  const [rows] = await db.query(
    `SELECT dep.*, (SELECT COUNT(*) FROM doctors d WHERE d.department_id = dep.id) AS doctor_count
     FROM departments dep ORDER BY dep.name`
  );
  res.json({ departments: rows });
});

const readBody = (body) => {
  v.requireFields(body, ['name']);
  const name = v.clean(body.name);
  if (name.length < 2 || name.length > 100) throw new ApiError(400, 'Department name must be 2 to 100 characters');
  const description = v.clean(body.description) || null;
  if (description && description.length > 500) throw new ApiError(400, 'Description can be at most 500 characters');
  const icon = v.clean(body.icon) || 'bi-hospital';
  if (!/^bi-[a-z0-9-]+$/.test(icon)) throw new ApiError(400, 'Icon must be a Bootstrap Icons class such as bi-heart-pulse');
  const is_active = body.is_active === undefined ? 1 : body.is_active ? 1 : 0;
  return { name, description, icon, is_active };
};

// POST /api/departments  (admin)
exports.create = asyncHandler(async (req, res) => {
  const d = readBody(req.body || {});
  const [dup] = await db.query('SELECT id FROM departments WHERE name = ?', [d.name]);
  if (dup.length) throw new ApiError(409, 'A department with this name already exists');
  const [r] = await db.query(
    'INSERT INTO departments (name, description, icon, is_active) VALUES (?, ?, ?, ?)',
    [d.name, d.description, d.icon, d.is_active]
  );
  res.status(201).json({ message: 'Department added', id: r.insertId });
});

// PUT /api/departments/:id  (admin)
exports.update = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.id);
  const d = readBody(req.body || {});
  const [dup] = await db.query('SELECT id FROM departments WHERE name = ? AND id <> ?', [d.name, id]);
  if (dup.length) throw new ApiError(409, 'A department with this name already exists');
  const [r] = await db.query(
    'UPDATE departments SET name = ?, description = ?, icon = ?, is_active = ? WHERE id = ?',
    [d.name, d.description, d.icon, d.is_active, id]
  );
  if (!r.affectedRows) throw new ApiError(404, 'Department not found');
  res.json({ message: 'Department updated' });
});

// DELETE /api/departments/:id  (admin) - blocked while doctors still belong to it
exports.remove = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.id);
  const [docs] = await db.query('SELECT COUNT(*) AS n FROM doctors WHERE department_id = ?', [id]);
  if (docs[0].n > 0) {
    throw new ApiError(409, 'This department still has doctors. Move them first, or mark the department inactive instead');
  }
  const [r] = await db.query('DELETE FROM departments WHERE id = ?', [id]);
  if (!r.affectedRows) throw new ApiError(404, 'Department not found');
  res.json({ message: 'Department deleted' });
});

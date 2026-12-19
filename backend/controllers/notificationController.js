const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const v = require('../utils/validators');

const COLS = 'id, type, title, message, appointment_id, is_read, UNIX_TIMESTAMP(created_at) AS ts';

// GET /api/notifications?limit=15&unread=1  - only the logged-in user's own notifications
exports.list = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 15, 1), 50);
  const onlyUnread = req.query.unread === '1';
  const [rows] = await db.query(
    `SELECT ${COLS} FROM notifications WHERE user_id = ? ${onlyUnread ? 'AND is_read = 0' : ''} ORDER BY created_at DESC, id DESC LIMIT ?`,
    [req.user.id, limit]
  );
  const [[c]] = await db.query('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND is_read = 0', [req.user.id]);
  res.json({ notifications: rows, unread: Number(c.n) });
});

// PATCH /api/notifications/:id/read
exports.markRead = asyncHandler(async (req, res) => {
  const id = v.toId(req.params.id);
  const [rows] = await db.query('SELECT id FROM notifications WHERE id = ? AND user_id = ?', [id, req.user.id]);
  if (!rows.length) throw new ApiError(404, 'Notification not found');
  await db.query('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [id, req.user.id]);
  const [[c]] = await db.query('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND is_read = 0', [req.user.id]);
  res.json({ message: 'Marked as read', unread: Number(c.n) });
});

// PATCH /api/notifications/read-all
exports.markAllRead = asyncHandler(async (req, res) => {
  await db.query('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0', [req.user.id]);
  res.json({ message: 'All notifications marked as read', unread: 0 });
});

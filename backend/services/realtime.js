// Live notifications over Socket.IO. Every connection must present a valid login token,
// and each user only ever joins their own private room.
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const db = require('../config/db');

let io = null;

function init(httpServer, allowedOrigins) {
  io = new Server(httpServer, {
    cors: { origin: allowedOrigins, methods: ['GET', 'POST'] },
    maxHttpBufferSize: 10 * 1024, // clients never need to send big messages
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      if (!token) return next(new Error('unauthorized'));
      const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
      const [rows] = await db.query('SELECT id, is_active, token_version FROM users WHERE id = ?', [payload.id]);
      const u = rows[0];
      if (!u || !u.is_active || payload.tv !== u.token_version) return next(new Error('unauthorized'));
      socket.data.userId = u.id;
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.data.userId}`);
  });
  return io;
}

const emitToUser = (userId, event, payload) => { if (io) io.to(`user:${userId}`).emit(event, payload); };
const disconnectUser = (userId) => { if (io) io.in(`user:${userId}`).disconnectSockets(true); };

module.exports = { init, emitToUser, disconnectUser };

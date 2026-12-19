const { validateEnv, isProd } = require('./config/env'); // loads .env first
const problems = validateEnv();
if (problems.length) {
  console.error('\nCannot start - fix these settings in backend/.env:\n' + problems.map((p) => ` - ${p}`).join('\n') + '\n');
  process.exit(1);
}

const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const db = require('./config/db');
const storage = require('./services/storage');
const limiters = require('./middleware/rateLimiters');
const { pending } = require('./scripts/migrate');
const realtime = require('./services/realtime');
const notificationService = require('./services/notificationService');
const reminderJob = require('./services/reminderJob');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
if (Number(process.env.TRUST_PROXY)) app.set('trust proxy', Number(process.env.TRUST_PROXY));
app.disable('x-powered-by');

// Images are loaded by the frontend from a different origin, so allow cross-origin reads of them.
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);
app.use(cors({
  exposedHeaders: ['Content-Disposition'], // lets the browser read the PDF file name across origins
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true); // no Origin = curl / server-to-server
    const err = new Error('Origin not allowed');
    err.code = 'CORS_DENIED';
    cb(err);
  },
}));
app.use(express.json({ limit: '100kb' }));

// Health check for hosting platforms. Reports database status without leaking details.
app.get('/api/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ status: 'ok', database: 'up' });
  } catch {
    res.status(503).json({ status: 'degraded', database: 'down' });
  }
});

// Locally stored profile photos (only used when STORAGE_DRIVER=local)
if (storage.driver === 'local') {
  app.use('/uploads', express.static(storage.staticRoot(), { index: false, dotfiles: 'ignore', maxAge: '7d' }));
}

app.use('/api', limiters.api);
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/profile', require('./routes/profileRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));
app.use('/api/medical', require('./routes/medicalRoutes'));
app.use('/api/reviews', require('./routes/reviewRoutes'));
app.use('/api/doctors', require('./routes/doctorRoutes'));
app.use('/api/patients', require('./routes/patientRoutes'));
app.use('/api/departments', require('./routes/departmentRoutes'));
app.use('/api/appointments', require('./routes/appointmentRoutes'));
app.use('/api/schedules', require('./routes/scheduleRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/contact', require('./routes/contactRoutes'));

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);
realtime.init(server, allowedOrigins);
notificationService.setRealtime(realtime);
server.listen(PORT, async () => {
  console.log(`API running on port ${PORT} (${isProd ? 'production' : 'development'})`);
  try {
    await db.query('SELECT 1');
    console.log('MySQL connected');
  } catch (err) {
    console.error('Could not connect to MySQL:', err.message);
    console.error('Check that MySQL is running, database/schema.sql + seed.sql are imported, and backend/.env is correct.');
    return;
  }
  try {
    const conn = await db.getConnection();
    const todo = await pending(conn).finally(() => conn.release());
    if (todo.length) {
      console.error(`\nDatabase upgrade needed. Run:  npm run migrate   (pending: ${todo.join(', ')})\n`);
      process.exit(1);
    }
    reminderJob.start();
  } catch (err) {
    console.error('Could not check database migrations:', err.message);
  }
});

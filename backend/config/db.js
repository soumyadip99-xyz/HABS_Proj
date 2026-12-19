require('dotenv').config();
const mysql = require('mysql2/promise');

// XAMPP default: user "root" with an empty password. Production values come from environment variables.
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'hospital_db',
  waitForConnections: true,
  connectionLimit: 10,
  dateStrings: true, // DATE/TIME columns come back as plain strings ("2026-11-05", "10:30:00")
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
});

module.exports = pool;

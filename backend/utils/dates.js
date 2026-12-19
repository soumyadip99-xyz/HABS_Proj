const pad = (n) => String(n).padStart(2, '0');

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const nowMinutes = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

// 0 = Sunday ... 6 = Saturday, independent of server timezone
const dayOfWeek = (dateStr) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

const toMinutes = (t) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

const fromMinutes = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}:00`;

const normalizeTime = (t) => (t && t.length === 5 ? `${t}:00` : t);

module.exports = { todayStr, nowMinutes, dayOfWeek, toMinutes, fromMinutes, normalizeTime };

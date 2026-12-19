const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// "2026-11-05" -> "05 Nov 2026" (string maths only, so no timezone surprises)
export const formatDate = (s) => {
  if (!s) return '-';
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  return `${String(d).padStart(2, '0')} ${MONTHS[m - 1]} ${y}`;
};

// "14:30:00" -> "2:30 PM"
export const formatTime = (t) => {
  if (!t) return '-';
  const [h, m] = t.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${suffix}`;
};

export const money = (n) => `\u20B9${Number(n || 0).toLocaleString('en-IN')}`;

export const todayISO = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export const isPastDate = (s) => String(s).slice(0, 10) < todayISO();

export const ageFrom = (dob) => {
  if (!dob) return null;
  const [y, m, d] = String(dob).slice(0, 10).split('-').map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age;
};

// "2026-11-10" -> "Tue 10 Nov" (string/UTC maths only, no timezone surprises)
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const formatDayShort = (s) => {
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MONTHS[m - 1]}`;
};

export const addDaysISO = (s, n) => {
  const [y, m, d] = String(s).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

// { date, time } from the API -> "Today, 2:30 PM" / "Tomorrow, 10:00 AM" / "Tue 10 Nov, 9:30 AM"
export const nextAvailableText = (na) => {
  if (!na) return null;
  const today = todayISO();
  const label = na.date === today ? 'Today' : na.date === addDaysISO(today, 1) ? 'Tomorrow' : formatDayShort(na.date);
  return `${label}, ${formatTime(na.time)}`;
};

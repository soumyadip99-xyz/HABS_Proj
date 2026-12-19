// Profile photos are stored in MySQL as a reference: a bare filename (local storage)
// or a full https URL (cloud storage). These helpers turn that into a URL the browser can load.
const base = () => (process.env.API_PUBLIC_URL || '').replace(/\/+$/, '');

const photoUrl = (ref) => {
  if (!ref) return null;
  if (/^https?:\/\//i.test(ref)) return ref;
  return `${base()}/uploads/profile/${encodeURIComponent(ref)}`;
};

// Mutates a DB row: replaces `profile_photo` (the stored reference) by `photo_url`.
// An uploaded photo wins over the older admin-entered photo_url, which stays as a fallback.
const attachPhoto = (row) => {
  if (!row) return row;
  row.photo_url = photoUrl(row.profile_photo) || row.photo_url || null;
  delete row.profile_photo;
  return row;
};

module.exports = { photoUrl, attachPhoto };

const fs = require('fs/promises');
const path = require('path');

const root = () => path.resolve(process.env.UPLOAD_DIR || 'uploads');
const dir = () => path.join(root(), 'profile');

// Stores the file on this server's disk. The reference saved in MySQL is just the file name.
async function save(buffer, filename) {
  await fs.mkdir(dir(), { recursive: true });
  await fs.writeFile(path.join(dir(), filename), buffer, { flag: 'wx' });
  return filename;
}

async function remove(ref) {
  // basename() makes path traversal impossible even if a bad value was ever stored
  await fs.unlink(path.join(dir(), path.basename(ref))).catch(() => {});
}

module.exports = { save, remove, staticRoot: root };

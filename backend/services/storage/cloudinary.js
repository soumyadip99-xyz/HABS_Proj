// Cloud storage adapter. NOTE: this adapter has not been run against a real Cloudinary account
// by the author - test it once with your own credentials before relying on it (see README).
let cloudinary;
const client = () => {
  if (!cloudinary) {
    try { ({ v2: cloudinary } = require('cloudinary')); } catch {
      throw new Error('STORAGE_DRIVER=cloudinary but the "cloudinary" package is not installed. Run: npm install cloudinary');
    }
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
      secure: true,
    });
  }
  return cloudinary;
};

// The reference stored in MySQL is the full https URL returned by Cloudinary.
function save(buffer, filename) {
  const publicId = `profile/${filename.replace(/\.[^.]+$/, '')}`;
  return new Promise((resolve, reject) => {
    client().uploader
      .upload_stream({ public_id: publicId, resource_type: 'image', overwrite: false }, (err, result) => (err ? reject(err) : resolve(result.secure_url)))
      .end(buffer);
  });
}

async function remove(ref) {
  const m = /\/(profile\/[^/.]+)\.[a-z]+$/i.exec(ref);
  if (m) await client().uploader.destroy(m[1]).catch(() => {});
}

module.exports = { save, remove };

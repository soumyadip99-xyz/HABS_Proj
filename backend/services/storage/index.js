// Picks the storage driver from STORAGE_DRIVER (local | cloudinary).
const driver = (process.env.STORAGE_DRIVER || 'local').toLowerCase();
if (!['local', 'cloudinary'].includes(driver)) throw new Error(`Unknown STORAGE_DRIVER "${driver}"`);
module.exports = { driver, ...require(`./${driver}`) };

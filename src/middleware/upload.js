const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const uploadsDir = path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const ALLOWED_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.png';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.png';
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    cb(null, `${file.fieldname}-${unique}${safeExt}`);
  },
});

function fileFilter(_req, file, cb) {
  if (ALLOWED_MIME.has(file.mimetype)) {
    return cb(null, true);
  }
  const err = new Error('Only image files (JPEG, PNG, WebP, GIF) are allowed.');
  err.statusCode = 400;
  return cb(err, false);
}

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB per image
  },
});

const articleImageUpload = upload.fields([
  { name: 'headerImage', maxCount: 1 },
  { name: 'middleImage', maxCount: 1 },
  { name: 'conclusionImage', maxCount: 1 },
  { name: 'extraImages', maxCount: 12 },
]);

const avatarUpload = upload.single('avatar');

function fileToPublicPath(file) {
  if (!file) return null;
  return `/uploads/${file.filename}`;
}

module.exports = {
  uploadsDir,
  articleImageUpload,
  avatarUpload,
  fileToPublicPath,
};

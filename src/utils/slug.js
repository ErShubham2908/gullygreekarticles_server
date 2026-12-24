const crypto = require('crypto');
const slugify = require('slugify');

function generateSlug(title) {
  const base = slugify(title || 'article', { lower: true, strict: true, trim: true }) || 'article';
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
}

function estimateReadTime(text = '') {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220));
}

function parseTags(rawTags) {
  if (!rawTags) return [];
  if (Array.isArray(rawTags)) {
    return rawTags
      .map((tag) => String(tag).trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 8);
  }
  return String(rawTags)
    .split(',')
    .map((tag) => tag.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 8);
}

module.exports = {
  generateSlug,
  estimateReadTime,
  parseTags,
};

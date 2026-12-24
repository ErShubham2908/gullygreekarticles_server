const assert = require('assert');
const { truncateToTwentyPercent, serializeArticleForViewer } = require('../utils/paywall');

const sampleBody = Array.from({ length: 100 }, (_, i) => `word${i + 1}`).join(' ');

// 1. Exact 20% truncation math
const result = truncateToTwentyPercent(sampleBody);
assert.strictEqual(result.totalWords, 100, 'Expected 100 total words');
assert.strictEqual(result.previewWords, 20, 'Expected 20 preview words (20%)');
assert.ok(result.preview.startsWith('word1 '), 'Preview should begin with word1');
assert.ok(result.preview.includes('word20'), 'Preview should include word20');
assert.ok(!result.preview.includes('word21'), 'Preview must NOT leak word21');

// 2. Guest viewing paid article => truncated + secondary images stripped
const paidArticle = {
  title: 'Premium Deep Dive',
  isPaid: true,
  body: sampleBody,
  headerImage: '/uploads/header.jpg',
  middleImage: '/uploads/middle.jpg',
  conclusionImage: '/uploads/conclusion.jpg',
  extraImages: ['/uploads/extra1.jpg'],
};

const guestPaid = serializeArticleForViewer(paidArticle, null);
assert.strictEqual(guestPaid.isTruncated, true);
assert.strictEqual(guestPaid.previewPercent, 20);
assert.strictEqual(guestPaid.headerImage, '/uploads/header.jpg');
assert.strictEqual(guestPaid.middleImage, null);
assert.strictEqual(guestPaid.conclusionImage, null);
assert.deepStrictEqual(guestPaid.extraImages, []);

// 3. Logged-in user viewing paid article => 100% unlocked
const loggedInPaid = serializeArticleForViewer(paidArticle, { _id: 'user1', role: 'user' });
assert.strictEqual(loggedInPaid.isTruncated, false);
assert.strictEqual(loggedInPaid.previewPercent, 100);
assert.ok(loggedInPaid.body.includes('word100'));
assert.strictEqual(loggedInPaid.middleImage, '/uploads/middle.jpg');
assert.strictEqual(loggedInPaid.conclusionImage, '/uploads/conclusion.jpg');
assert.strictEqual(loggedInPaid.extraImages.length, 1);

// 4. Guest viewing free article => 100% unlocked
const freeArticle = { ...paidArticle, isPaid: false };
const guestFree = serializeArticleForViewer(freeArticle, null);
assert.strictEqual(guestFree.isTruncated, false);
assert.strictEqual(guestFree.previewPercent, 100);
assert.ok(guestFree.body.includes('word100'));

console.log('PASS: All server-side 20% paywall assertions passed!');

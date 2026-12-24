/**
 * Server-side 20% paywall enforcement for unauthenticated readers.
 * Guests never receive the remaining 80% of a paid article over the network.
 */
function truncateToTwentyPercent(text = '') {
  const cleaned = String(text).trim();
  if (!cleaned) {
    return { preview: '', totalWords: 0, previewWords: 0 };
  }

  const words = cleaned.split(/\s+/).filter(Boolean);
  const totalWords = words.length;
  const previewWords = Math.max(1, Math.ceil(totalWords * 0.2));

  // Preserve paragraph breaks within the first `previewWords` words
  let remaining = previewWords;
  const paragraphs = cleaned.split(/\n\s*\n/);
  const keptParagraphs = [];

  for (const para of paragraphs) {
    if (remaining <= 0) break;
    const paraWords = para.trim().split(/\s+/).filter(Boolean);
    if (paraWords.length <= remaining) {
      keptParagraphs.push(para.trim());
      remaining -= paraWords.length;
    } else {
      keptParagraphs.push(paraWords.slice(0, remaining).join(' ') + '…');
      remaining = 0;
    }
  }

  return {
    preview: keptParagraphs.join('\n\n'),
    totalWords,
    previewWords,
  };
}

function serializeArticleForViewer(articleDoc, viewer) {
  const article = articleDoc.toObject ? articleDoc.toObject() : { ...articleDoc };
  const isLocked = Boolean(article.isPaid && !viewer);

  if (!isLocked) {
    const totalWords = String(article.body || '').trim().split(/\s+/).filter(Boolean).length;
    return {
      ...article,
      isTruncated: false,
      previewPercent: 100,
      totalWords,
      previewWords: totalWords,
    };
  }

  const { preview, totalWords, previewWords } = truncateToTwentyPercent(article.body);

  return {
    ...article,
    body: preview,
    middleImage: null,
    conclusionImage: null,
    extraImages: [],
    isTruncated: true,
    previewPercent: 20,
    totalWords,
    previewWords,
  };
}

function serializeArticleSummary(articleDoc) {
  const article = articleDoc.toObject ? articleDoc.toObject() : { ...articleDoc };
  const plain = String(article.body || '').replace(/\s+/g, ' ').trim();
  const excerptWords = plain.split(' ').slice(0, 28);
  const excerpt = excerptWords.join(' ') + (plain.split(' ').length > 28 ? '…' : '');

  return {
    ...article,
    excerpt,
    body: undefined,
  };
}

module.exports = {
  truncateToTwentyPercent,
  serializeArticleForViewer,
  serializeArticleSummary,
};

const Article = require('../models/Article');
const User = require('../models/User');
const Notification = require('../models/Notification');
const Comment = require('../models/Comment');
const { generateSlug, estimateReadTime, parseTags } = require('../utils/slug');
const { serializeArticleForViewer, serializeArticleSummary } = require('../utils/paywall');
const { fileToPublicPath } = require('../middleware/upload');

function parseBoolean(val) {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    return val.toLowerCase() === 'true' || val === '1' || val === 'on';
  }
  return false;
}

async function listArticles(req, res, next) {
  try {
    const {
      search = '',
      tag = '',
      access = 'all',
      author = '',
      sort = 'latest',
      page = 1,
      limit = 12,
    } = req.query;

    const filter = { status: 'published' };

    if (access === 'free') filter.isPaid = false;
    if (access === 'paid') filter.isPaid = true;
    if (tag) filter.tags = String(tag).trim().toLowerCase();
    if (author) filter.author = author;

    if (search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: regex }, { subtitle: regex }, { tags: regex }];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));
    const skip = (pageNum - 1) * limitNum;

    let sortSpec = { createdAt: -1 };
    if (sort === 'trending') sortSpec = { clapsCount: -1, views: -1, createdAt: -1 };
    if (sort === 'views') sortSpec = { views: -1, createdAt: -1 };

    const [items, total, tagAgg] = await Promise.all([
      Article.find(filter)
        .populate('author', 'name avatar role bio')
        .sort(sortSpec)
        .skip(skip)
        .limit(limitNum),
      Article.countDocuments(filter),
      Article.aggregate([
        { $match: { status: 'published' } },
        { $unwind: '$tags' },
        { $group: { _id: '$tags', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 12 },
      ]),
    ]);

    return res.json({
      articles: items.map(serializeArticleSummary),
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
      popularTags: tagAgg.map((t) => ({ name: t._id, count: t.count })),
    });
  } catch (err) {
    return next(err);
  }
}

async function listMyArticles(req, res, next) {
  try {
    const articles = await Article.find({ author: req.user._id }).sort({ createdAt: -1 });
    return res.json({
      articles: articles.map(serializeArticleSummary),
    });
  } catch (err) {
    return next(err);
  }
}

async function getArticleBySlug(req, res, next) {
  try {
    const { slug } = req.params;
    const article = await Article.findOne({ slug }).populate('author', 'name avatar role bio followers');

    if (!article) {
      return res.status(404).json({ message: 'Article not found.' });
    }

    const isOwnerOrAdmin =
      req.user &&
      (req.user.role === 'admin' || req.user._id.toString() === article.author._id.toString());

    if (article.status !== 'published' && !isOwnerOrAdmin) {
      return res.status(404).json({ message: 'Article not found.' });
    }

    // Increment view count asynchronously
    await Article.updateOne({ _id: article._id }, { $inc: { views: 1 } });
    article.views += 1;

    const serialized = serializeArticleForViewer(article, req.user);
    const hasBookmarked = req.user
      ? req.user.bookmarks.some((id) => id.toString() === article._id.toString())
      : false;
    const isFollowingAuthor = req.user
      ? article.author.followers.some((id) => id.toString() === req.user._id.toString())
      : false;

    return res.json({
      article: {
        ...serialized,
        hasBookmarked,
        isFollowingAuthor,
        author: {
          _id: article.author._id,
          name: article.author.name,
          avatar: article.author.avatar,
          role: article.author.role,
          bio: article.author.bio,
          followersCount: article.author.followers.length,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getArticleById(req, res, next) {
  try {
    const article = await Article.findById(req.params.id).populate('author', 'name avatar role bio');
    if (!article) {
      return res.status(404).json({ message: 'Article not found.' });
    }

    const isOwnerOrAdmin =
      req.user.role === 'admin' || req.user._id.toString() === article.author._id.toString();

    if (!isOwnerOrAdmin) {
      return res.status(403).json({ message: 'Not allowed to edit this article.' });
    }

    return res.json({ article });
  } catch (err) {
    return next(err);
  }
}

async function createArticle(req, res, next) {
  try {
    const {
      title,
      subtitle = '',
      body,
      tags,
      isPaid = false,
      status = 'published',
      headerImageUrl,
      middleImageUrl,
      conclusionImageUrl,
      extraImageUrls,
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Title is required.' });
    }
    if (!body || !String(body).trim()) {
      return res.status(400).json({ message: 'Article content is required.' });
    }

    const files = req.files || {};
    const headerImage =
      fileToPublicPath(files.headerImage?.[0]) || (headerImageUrl ? String(headerImageUrl).trim() : null);

    if (!headerImage) {
      return res.status(400).json({
        message: 'A header image is compulsory. Please upload the first header photo.',
      });
    }

    const middleImage =
      fileToPublicPath(files.middleImage?.[0]) ||
      (middleImageUrl ? String(middleImageUrl).trim() : null);
    const conclusionImage =
      fileToPublicPath(files.conclusionImage?.[0]) ||
      (conclusionImageUrl ? String(conclusionImageUrl).trim() : null);

    const uploadedExtras = (files.extraImages || []).map(fileToPublicPath).filter(Boolean);
    let urlExtras = [];
    if (extraImageUrls) {
      urlExtras = Array.isArray(extraImageUrls)
        ? extraImageUrls.filter(Boolean).map((u) => String(u).trim())
        : String(extraImageUrls)
            .split(',')
            .map((u) => u.trim())
            .filter(Boolean);
    }

    const parsedPaid = parseBoolean(isPaid);

    const article = await Article.create({
      title: String(title).trim(),
      slug: generateSlug(title),
      subtitle: String(subtitle).trim(),
      body: String(body).trim(),
      tags: parseTags(tags),
      isPaid: parsedPaid,
      headerImage,
      middleImage,
      conclusionImage,
      extraImages: [...uploadedExtras, ...urlExtras],
      author: req.user._id,
      status: status === 'draft' ? 'draft' : 'published',
      readTimeMinutes: estimateReadTime(body),
    });

    await article.populate('author', 'name avatar role bio followers');

    if (article.status === 'published') {
      const io = req.app.get('io');
      if (io) {
        io.emit('article:published', {
          article: serializeArticleSummary(article),
        });
      }

      // Notify followers asynchronously
      const followerIds = article.author.followers || [];
      if (followerIds.length > 0) {
        const docs = followerIds.map((recipientId) => ({
          recipient: recipientId,
          actor: req.user._id,
          type: 'new_article',
          message: `${req.user.name} published "${article.title}"`,
          link: `/articles/${article.slug}`,
        }));
        const created = await Notification.insertMany(docs);
        if (io) {
          created.forEach((n) => {
            io.to(`user:${n.recipient.toString()}`).emit('notification:new', { notification: n });
          });
        }
      }
    }

    return res.status(201).json({ article });
  } catch (err) {
    return next(err);
  }
}

async function updateArticle(req, res, next) {
  try {
    const article = await Article.findById(req.params.id);
    if (!article) {
      return res.status(404).json({ message: 'Article not found.' });
    }

    const isOwnerOrAdmin =
      req.user.role === 'admin' || req.user._id.toString() === article.author.toString();
    if (!isOwnerOrAdmin) {
      return res.status(403).json({ message: 'You do not have permission to edit this article.' });
    }

    const {
      title,
      subtitle,
      body,
      tags,
      isPaid,
      status,
      removeMiddleImage,
      removeConclusionImage,
      existingExtraImages,
    } = req.body;

    if (title !== undefined && String(title).trim()) article.title = String(title).trim();
    if (subtitle !== undefined) article.subtitle = String(subtitle).trim();
    if (body !== undefined && String(body).trim()) {
      article.body = String(body).trim();
      article.readTimeMinutes = estimateReadTime(article.body);
    }
    if (tags !== undefined) article.tags = parseTags(tags);
    if (status === 'draft' || status === 'published') article.status = status;

    if (isPaid !== undefined) {
      article.isPaid = parseBoolean(isPaid);
    }

    const files = req.files || {};
    if (files.headerImage?.[0]) {
      article.headerImage = fileToPublicPath(files.headerImage[0]);
    }
    if (files.middleImage?.[0]) {
      article.middleImage = fileToPublicPath(files.middleImage[0]);
    } else if (parseBoolean(removeMiddleImage)) {
      article.middleImage = null;
    }

    if (files.conclusionImage?.[0]) {
      article.conclusionImage = fileToPublicPath(files.conclusionImage[0]);
    } else if (parseBoolean(removeConclusionImage)) {
      article.conclusionImage = null;
    }

    let keptExtras = article.extraImages || [];
    if (existingExtraImages !== undefined) {
      try {
        const parsed = typeof existingExtraImages === 'string'
          ? JSON.parse(existingExtraImages)
          : existingExtraImages;
        keptExtras = Array.isArray(parsed) ? parsed.filter(Boolean) : [];
      } catch {
        keptExtras = [];
      }
    }

    const uploadedExtras = (files.extraImages || []).map(fileToPublicPath).filter(Boolean);
    article.extraImages = [...keptExtras, ...uploadedExtras];

    await article.save();
    await article.populate('author', 'name avatar role bio');

    return res.json({ article });
  } catch (err) {
    return next(err);
  }
}

async function deleteArticle(req, res, next) {
  try {
    const article = await Article.findById(req.params.id);
    if (!article) {
      return res.status(404).json({ message: 'Article not found.' });
    }

    const isOwnerOrAdmin =
      req.user.role === 'admin' || req.user._id.toString() === article.author.toString();
    if (!isOwnerOrAdmin) {
      return res.status(403).json({ message: 'You do not have permission to delete this article.' });
    }

    await Promise.all([
      Comment.deleteMany({ article: article._id }),
      User.updateMany({ bookmarks: article._id }, { $pull: { bookmarks: article._id } }),
      article.deleteOne(),
    ]);

    return res.json({ message: 'Article deleted successfully.' });
  } catch (err) {
    return next(err);
  }
}

async function clapArticle(req, res, next) {
  try {
    const article = await Article.findById(req.params.id);
    if (!article) {
      return res.status(404).json({ message: 'Article not found.' });
    }

    article.clapsCount += 1;
    const alreadyInList = article.clappedBy.some(
      (id) => id.toString() === req.user._id.toString()
    );
    if (!alreadyInList) {
      article.clappedBy.push(req.user._id);
    }

    await article.save();

    const io = req.app.get('io');
    if (io) {
      io.to(`article:${article.slug}`).emit('article:clap', {
        articleId: article._id.toString(),
        slug: article.slug,
        clapsCount: article.clapsCount,
      });
    }

    return res.json({ clapsCount: article.clapsCount });
  } catch (err) {
    return next(err);
  }
}

async function toggleBookmark(req, res, next) {
  try {
    const articleId = req.params.id;
    const article = await Article.findById(articleId);
    if (!article) {
      return res.status(404).json({ message: 'Article not found.' });
    }

    const user = await User.findById(req.user._id);
    const exists = user.bookmarks.some((id) => id.toString() === articleId);

    if (exists) {
      user.bookmarks = user.bookmarks.filter((id) => id.toString() !== articleId);
    } else {
      user.bookmarks.push(article._id);
    }
    await user.save();

    return res.json({
      bookmarked: !exists,
      bookmarks: user.bookmarks,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listArticles,
  listMyArticles,
  getArticleBySlug,
  getArticleById,
  createArticle,
  updateArticle,
  deleteArticle,
  clapArticle,
  toggleBookmark,
};

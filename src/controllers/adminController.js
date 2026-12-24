const User = require('../models/User');
const Article = require('../models/Article');
const Comment = require('../models/Comment');
const { generateSlug, estimateReadTime, parseTags } = require('../utils/slug');
const { fileToPublicPath } = require('../middleware/upload');

async function getStats(_req, res, next) {
  try {
    const [
      totalUsers,
      totalSuperusers,
      totalAdmins,
      totalArticles,
      paidArticles,
      freeArticles,
      aggStats,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'superuser' }),
      User.countDocuments({ role: 'admin' }),
      Article.countDocuments(),
      Article.countDocuments({ isPaid: true }),
      Article.countDocuments({ isPaid: false }),
      Article.aggregate([
        {
          $group: {
            _id: null,
            totalViews: { $sum: '$views' },
            totalClaps: { $sum: '$clapsCount' },
          },
        },
      ]),
    ]);

    return res.json({
      stats: {
        totalUsers,
        totalSuperusers,
        totalAdmins,
        totalArticles,
        paidArticles,
        freeArticles,
        totalViews: aggStats[0]?.totalViews || 0,
        totalClaps: aggStats[0]?.totalClaps || 0,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function listUsers(req, res, next) {
  try {
    const { search = '', role = 'all' } = req.query;
    const filter = {};
    if (role !== 'all' && ['user', 'superuser', 'admin'].includes(role)) {
      filter.role = role;
    }
    if (search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: regex }, { email: regex }];
    }

    const users = await User.find(filter).sort({ createdAt: -1 });
    return res.json({
      users: users.map((u) => u.toSafeObject()),
    });
  } catch (err) {
    return next(err);
  }
}

async function createUser(req, res, next) {
  try {
    const { name, email, password, role = 'user', bio = '' } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ message: 'A user with this email already exists.' });
    }

    const safeRole = ['user', 'superuser', 'admin'].includes(role) ? role : 'user';
    const passwordHash = await User.hashPassword(password);

    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash,
      role: safeRole,
      bio: String(bio).trim().slice(0, 300),
    });

    return res.status(201).json({ user: user.toSafeObject() });
  } catch (err) {
    return next(err);
  }
}

async function updateUser(req, res, next) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const { name, role, isActive, bio } = req.body;
    if (name !== undefined && String(name).trim()) user.name = String(name).trim();
    if (bio !== undefined) user.bio = String(bio).trim().slice(0, 300);
    if (role !== undefined && ['user', 'superuser', 'admin'].includes(role)) {
      user.role = role;
    }
    if (typeof isActive === 'boolean') {
      user.isActive = isActive;
    }

    await user.save();
    return res.json({ user: user.toSafeObject() });
  } catch (err) {
    return next(err);
  }
}

async function deleteUser(req, res, next) {
  try {
    const targetId = req.params.id;
    if (targetId === req.user._id.toString()) {
      return res.status(400).json({ message: 'Admin cannot delete their own active account.' });
    }

    const user = await User.findById(targetId);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const userArticles = await Article.find({ author: user._id }).select('_id');
    const articleIds = userArticles.map((a) => a._id);

    await Promise.all([
      Comment.deleteMany({ $or: [{ author: user._id }, { article: { $in: articleIds } }] }),
      Article.deleteMany({ author: user._id }),
      User.updateMany({}, { $pull: { followers: user._id, following: user._id } }),
      user.deleteOne(),
    ]);

    return res.json({
      message: `Removed user "${user.name}" and ${articleIds.length} associated article(s).`,
    });
  } catch (err) {
    return next(err);
  }
}

async function listAllArticles(req, res, next) {
  try {
    const { search = '', access = 'all', status = 'all' } = req.query;
    const filter = {};
    if (access === 'free') filter.isPaid = false;
    if (access === 'paid') filter.isPaid = true;
    if (status === 'draft' || status === 'published') filter.status = status;

    if (search.trim()) {
      const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: regex }, { subtitle: regex }, { tags: regex }];
    }

    const articles = await Article.find(filter)
      .populate('author', 'name email role avatar')
      .sort({ createdAt: -1 });

    return res.json({ articles });
  } catch (err) {
    return next(err);
  }
}

async function createArticleAsAdmin(req, res, next) {
  try {
    const {
      title,
      subtitle = '',
      body,
      tags,
      isPaid = false,
      status = 'published',
      authorId,
      headerImageUrl,
    } = req.body;

    if (!title || !body) {
      return res.status(400).json({ message: 'Title and content are required.' });
    }

    const files = req.files || {};
    const headerImage =
      fileToPublicPath(files.headerImage?.[0]) || (headerImageUrl ? String(headerImageUrl).trim() : null);

    if (!headerImage) {
      return res.status(400).json({ message: 'Header image is compulsory.' });
    }

    const parsedPaid = isPaid === true || isPaid === 'true';

    let authorRef = req.user._id;
    if (authorId) {
      const chosen = await User.findById(authorId);
      if (chosen) authorRef = chosen._id;
    }

    const article = await Article.create({
      title: String(title).trim(),
      slug: generateSlug(title),
      subtitle: String(subtitle).trim(),
      body: String(body).trim(),
      tags: parseTags(tags),
      isPaid: parsedPaid,
      headerImage,
      middleImage: fileToPublicPath(files.middleImage?.[0]) || null,
      conclusionImage: fileToPublicPath(files.conclusionImage?.[0]) || null,
      extraImages: (files.extraImages || []).map(fileToPublicPath).filter(Boolean),
      author: authorRef,
      status: status === 'draft' ? 'draft' : 'published',
      readTimeMinutes: estimateReadTime(body),
    });

    await article.populate('author', 'name email role avatar');
    return res.status(201).json({ article });
  } catch (err) {
    return next(err);
  }
}

async function deleteArticleAsAdmin(req, res, next) {
  try {
    const article = await Article.findById(req.params.id);
    if (!article) {
      return res.status(404).json({ message: 'Article not found.' });
    }

    await Promise.all([
      Comment.deleteMany({ article: article._id }),
      User.updateMany({ bookmarks: article._id }, { $pull: { bookmarks: article._id } }),
      article.deleteOne(),
    ]);

    return res.json({ message: `Removed article "${article.title}".` });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getStats,
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  listAllArticles,
  createArticleAsAdmin,
  deleteArticleAsAdmin,
};

const User = require('../models/User');
const Article = require('../models/Article');
const Notification = require('../models/Notification');
const { serializeArticleSummary } = require('../utils/paywall');
const { fileToPublicPath } = require('../middleware/upload');

async function getUserProfile(req, res, next) {
  try {
    const user = await User.findById(req.params.id).populate({
      path: 'bookmarks',
      populate: { path: 'author', select: 'name avatar role' },
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const articles = await Article.find({
      author: user._id,
      status: 'published',
    })
      .populate('author', 'name avatar role bio')
      .sort({ createdAt: -1 });

    const isSelf = req.user && req.user._id.toString() === user._id.toString();
    const isFollowing = req.user
      ? user.followers.some((id) => id.toString() === req.user._id.toString())
      : false;

    return res.json({
      profile: {
        _id: user._id,
        name: user.name,
        email: isSelf ? user.email : undefined,
        role: user.role,
        bio: user.bio,
        avatar: user.avatar,
        followersCount: user.followers.length,
        followingCount: user.following.length,
        isFollowing,
        createdAt: user.createdAt,
      },
      articles: articles.map(serializeArticleSummary),
      bookmarks: isSelf
        ? user.bookmarks.filter(Boolean).map(serializeArticleSummary)
        : [],
    });
  } catch (err) {
    return next(err);
  }
}

async function updateMyProfile(req, res, next) {
  try {
    const user = await User.findById(req.user._id);
    const { name, bio } = req.body;

    if (name !== undefined && String(name).trim()) user.name = String(name).trim();
    if (bio !== undefined) user.bio = String(bio).trim().slice(0, 300);
    if (req.file) {
      user.avatar = fileToPublicPath(req.file);
    }

    await user.save();
    return res.json({ user: user.toSafeObject() });
  } catch (err) {
    return next(err);
  }
}

async function toggleFollow(req, res, next) {
  try {
    const targetId = req.params.id;
    if (targetId === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot follow yourself.' });
    }

    const [target, current] = await Promise.all([
      User.findById(targetId),
      User.findById(req.user._id),
    ]);

    if (!target) {
      return res.status(404).json({ message: 'Author not found.' });
    }

    const alreadyFollowing = current.following.some((id) => id.toString() === targetId);

    if (alreadyFollowing) {
      current.following = current.following.filter((id) => id.toString() !== targetId);
      target.followers = target.followers.filter((id) => id.toString() !== req.user._id.toString());
    } else {
      current.following.push(target._id);
      target.followers.push(current._id);

      const notification = await Notification.create({
        recipient: target._id,
        actor: current._id,
        type: 'follow',
        message: `${current.name} started following you`,
        link: `/profile/${current._id}`,
      });
      const io = req.app.get('io');
      if (io) {
        io.to(`user:${target._id.toString()}`).emit('notification:new', { notification });
      }
    }

    await Promise.all([current.save(), target.save()]);

    return res.json({
      following: !alreadyFollowing,
      followersCount: target.followers.length,
    });
  } catch (err) {
    return next(err);
  }
}

async function getMyNotifications(req, res, next) {
  try {
    const notifications = await Notification.find({ recipient: req.user._id })
      .sort({ createdAt: -1 })
      .limit(25);

    const unreadCount = await Notification.countDocuments({
      recipient: req.user._id,
      isRead: false,
    });

    return res.json({ notifications, unreadCount });
  } catch (err) {
    return next(err);
  }
}

async function markNotificationsRead(req, res, next) {
  try {
    await Notification.updateMany(
      { recipient: req.user._id, isRead: false },
      { $set: { isRead: true } }
    );
    return res.json({ message: 'Notifications marked as read.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getUserProfile,
  updateMyProfile,
  toggleFollow,
  getMyNotifications,
  markNotificationsRead,
};

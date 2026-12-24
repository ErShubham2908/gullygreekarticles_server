const Comment = require('../models/Comment');
const Article = require('../models/Article');
const Notification = require('../models/Notification');

async function getComments(req, res, next) {
  try {
    const comments = await Comment.find({ article: req.params.id })
      .populate('author', 'name avatar role')
      .sort({ createdAt: -1 });

    return res.json({ comments });
  } catch (err) {
    return next(err);
  }
}

async function addComment(req, res, next) {
  try {
    const { text, parentComment = null } = req.body;
    if (!text || !String(text).trim()) {
      return res.status(400).json({ message: 'Comment text is required.' });
    }

    const article = await Article.findById(req.params.id);
    if (!article) {
      return res.status(404).json({ message: 'Article not found.' });
    }

    const comment = await Comment.create({
      article: article._id,
      author: req.user._id,
      text: String(text).trim(),
      parentComment: parentComment || null,
    });

    await comment.populate('author', 'name avatar role');

    const io = req.app.get('io');
    if (io) {
      io.to(`article:${article.slug}`).emit('comment:new', {
        slug: article.slug,
        comment,
      });
    }

    if (article.author.toString() !== req.user._id.toString()) {
      const notification = await Notification.create({
        recipient: article.author,
        actor: req.user._id,
        type: 'comment',
        message: `${req.user.name} commented on "${article.title}"`,
        link: `/articles/${article.slug}`,
      });
      if (io) {
        io.to(`user:${article.author.toString()}`).emit('notification:new', { notification });
      }
    }

    return res.status(201).json({ comment });
  } catch (err) {
    return next(err);
  }
}

async function deleteComment(req, res, next) {
  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) {
      return res.status(404).json({ message: 'Comment not found.' });
    }

    const isOwnerOrAdmin =
      req.user.role === 'admin' || req.user._id.toString() === comment.author.toString();

    if (!isOwnerOrAdmin) {
      return res.status(403).json({ message: 'Not allowed to delete this comment.' });
    }

    await comment.deleteOne();
    return res.json({ message: 'Comment deleted.' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getComments,
  addComment,
  deleteComment,
};

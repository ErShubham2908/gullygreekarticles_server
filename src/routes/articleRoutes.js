const express = require('express');
const {
  listArticles,
  listMyArticles,
  getArticleBySlug,
  getArticleById,
  createArticle,
  updateArticle,
  deleteArticle,
  clapArticle,
  toggleBookmark,
} = require('../controllers/articleController');
const { getComments, addComment } = require('../controllers/commentController');
const { protect, optionalAuth } = require('../middleware/auth');
const { articleImageUpload } = require('../middleware/upload');

const router = express.Router();

router.get('/', listArticles);
router.get('/me/mine', protect, listMyArticles);
router.get('/by-id/:id', protect, getArticleById);
router.get('/:slug', optionalAuth, getArticleBySlug);

router.post('/', protect, articleImageUpload, createArticle);
router.put('/:id', protect, articleImageUpload, updateArticle);
router.delete('/:id', protect, deleteArticle);

router.post('/:id/clap', protect, clapArticle);
router.post('/:id/bookmark', protect, toggleBookmark);

router.get('/:id/comments', getComments);
router.post('/:id/comments', protect, addComment);

module.exports = router;

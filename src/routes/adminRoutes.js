const express = require('express');
const {
  getStats,
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  listAllArticles,
  createArticleAsAdmin,
  deleteArticleAsAdmin,
} = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/auth');
const { articleImageUpload } = require('../middleware/upload');

const router = express.Router();

router.use(protect, authorize('admin'));

router.get('/stats', getStats);

router.get('/users', listUsers);
router.post('/users', createUser);
router.patch('/users/:id', updateUser);
router.delete('/users/:id', deleteUser);

router.get('/articles', listAllArticles);
router.post('/articles', articleImageUpload, createArticleAsAdmin);
router.delete('/articles/:id', deleteArticleAsAdmin);

module.exports = router;

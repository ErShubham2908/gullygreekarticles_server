const express = require('express');
const {
  getUserProfile,
  updateMyProfile,
  toggleFollow,
  getMyNotifications,
  markNotificationsRead,
} = require('../controllers/userController');
const { protect, optionalAuth } = require('../middleware/auth');
const { avatarUpload } = require('../middleware/upload');

const router = express.Router();

router.get('/me/notifications', protect, getMyNotifications);
router.post('/me/notifications/read', protect, markNotificationsRead);
router.put('/me', protect, avatarUpload, updateMyProfile);

router.get('/:id', optionalAuth, getUserProfile);
router.post('/:id/follow', protect, toggleFollow);

module.exports = router;

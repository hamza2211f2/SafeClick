const express = require('express');
const { register, login, refresh, logout, getMe, updateProfile, updatePassword } = require('../../controllers/authController');
const { protect } = require('../../middleware/authMiddleware');
const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/refresh', refresh);
router.post('/logout', protect, logout);
router.post('/logout-all', protect, logout); // simple alias
router.get('/me', protect, getMe);
router.put('/profile', protect, updateProfile);
router.put('/password', protect, updatePassword);

module.exports = router;

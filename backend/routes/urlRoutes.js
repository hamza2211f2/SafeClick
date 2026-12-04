const express = require('express');
const { scanUrl } = require('../controllers/urlController');
const { optionalAuth } = require('../middleware/authMiddleware');

const router = express.Router();

// Optional auth allows guests to scan while enabling history for logged-in users.
router.post('/scan', optionalAuth, scanUrl);

module.exports = router;

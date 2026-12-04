const express = require('express');
const { checkEmailBreach } = require('../controllers/emailController');
const { optionalAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/check', optionalAuth, checkEmailBreach);

module.exports = router;

const express = require('express');
const multer = require('multer');
const { scanQrCode } = require('../controllers/qrController');
const { optionalAuth } = require('../middleware/authMiddleware');

const router = express.Router();

// Store uploads in memory; validate file type/size before processing.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
});

router.post('/scan', optionalAuth, upload.single('qrImage'), scanQrCode);

module.exports = router;

const express = require('express');
const multer = require('multer');
const { scanUrl } = require('../../controllers/urlController');
const { scanQrCode } = require('../../controllers/qrController');
const { checkEmailBreach } = require('../../controllers/emailController');
const { listScans, getScanById, deleteScan } = require('../../controllers/scanController');
const { protect, optionalAuth } = require('../../middleware/authMiddleware');
const { isValidUrl } = require('../../utils/validators');
const { analyzeUrl } = require('../../utils/urlAnalyzer');
const ScanRecord = require('../../models/ScanRecord');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

router.post('/url', optionalAuth, scanUrl);
router.post('/qr', optionalAuth, upload.single('qrImage'), scanQrCode);
router.post('/email', optionalAuth, checkEmailBreach);

// Bulk URL scan (JSON {urls:[]} or CSV file field "file")
router.post('/bulk', optionalAuth, upload.single('file'), async (req, res, next) => {
  try {
    let urls = [];
    if (Array.isArray(req.body.urls)) urls = req.body.urls;
    else if (typeof req.body.urls === 'string') {
      try { const parsed = JSON.parse(req.body.urls); if (Array.isArray(parsed)) urls = parsed; } catch { urls = req.body.urls.split(/[\n,]/); }
    }
    if (req.file) {
      const text = req.file.buffer.toString('utf8');
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      // support CSV with header "url"
      for (const line of lines) {
        const parts = line.split(',').map((p) => p.trim().replace(/^"|"$/g, ''));
        for (const p of parts) if (p.toLowerCase() !== 'url') urls.push(p);
      }
    }
    urls = [...new Set(urls.map((u) => String(u).trim()).filter(Boolean))].slice(0, 50);
    if (!urls.length) { res.status(400); throw new Error('Provide urls array or CSV file with URLs'); }

    const results = [];
    for (const url of urls) {
      if (!isValidUrl(url)) { results.push({ url, error: 'Invalid URL' }); continue; }
      try {
        const analysis = await analyzeUrl(url);
        const verdict = ['safe', 'suspicious', 'malicious', 'unknown'].includes(analysis.riskLevel) ? analysis.riskLevel : 'unknown';
        const riskScore = Math.max(0, Math.min(100, Number(analysis.score || 0)));
        if (req.user) {
          await ScanRecord.create({ user: req.user._id, type: 'url', target: url, verdict, riskScore, details: { ...analysis, bulk: true }, matchedIndicators: analysis.matchedIndicators || [] });
        }
        results.push({ url, verdict, riskScore, summary: analysis.summary });
      } catch (err) {
        results.push({ url, error: err.message });
      }
    }
    res.status(200).json({ results, total: results.length });
  } catch (error) { next(error); }
});

router.get('/', protect, listScans);
router.get('/:id', protect, getScanById);
router.delete('/:id', protect, deleteScan);

module.exports = router;

const jsQR = require('jsqr');
const { analyzeUrl } = require('../utils/urlAnalyzer');
const { isValidUrl } = require('../utils/validators');
const ScanRecord = require('../models/ScanRecord');
const { logAudit } = require('../utils/audit');

async function loadJimp() {
  const mod = await import('jimp');
  return mod.Jimp || mod.default || mod;
}
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

const scanQrCode = async (req, res, next) => {
  try {
    if (!req.file) { res.status(400); throw new Error('A QR code image file is required (field: qrImage)'); }
    const { mimetype, size, buffer } = req.file;
    if (!ALLOWED_MIME_TYPES.has(mimetype)) { res.status(400); throw new Error('Invalid image type. Only PNG, JPEG, and WEBP are allowed'); }
    if (size > 5 * 1024 * 1024) { res.status(400); throw new Error('Image file is too large. Maximum size is 5MB'); }

    let decodedText = null;
    try {
      const Jimp = await loadJimp();
      const image = typeof Jimp.read === 'function' ? await Jimp.read(buffer) : await Jimp.fromBuffer(buffer);
      const { data, width, height } = image.bitmap;
      const qrCode = jsQR(new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength), width, height);
      decodedText = qrCode?.data ? String(qrCode.data).trim() : null;
    } catch {
      res.status(400); throw new Error('Unable to read the uploaded image. Please upload a valid PNG, JPEG, or WEBP image');
    }

    if (!decodedText) { res.status(422); throw new Error('No QR code could be detected in the uploaded image. Please try a clearer image'); }

    let responsePayload;
    let verdict = 'unknown';
    let riskScore = 0;
    let matchedIndicators = [];
    if (isValidUrl(decodedText)) {
      const analysis = await analyzeUrl(decodedText);
      verdict = ['safe', 'suspicious', 'malicious', 'unknown'].includes(analysis.riskLevel) ? analysis.riskLevel : 'unknown';
      riskScore = Math.max(0, Math.min(100, Number(analysis.score || 0)));
      matchedIndicators = analysis.matchedIndicators || [];
      responsePayload = { type: 'url', decodedContent: decodedText, message: 'QR code decoded successfully. The extracted URL was analyzed.', urlAnalysis: analysis, riskLevel: verdict, status: analysis.status || 'completed' };
    } else {
      verdict = 'unknown'; riskScore = 0;
      responsePayload = { type: 'text', decodedContent: decodedText, message: 'QR code decoded successfully, but the payload is not a valid http/https URL.', warning: 'The QR content is plain text. Do not open or trust unknown commands, payment requests, or links without verification.', riskLevel: 'unknown', status: 'completed' };
    }

    let record = null;
    if (req.user) {
      record = await ScanRecord.create({ user: req.user._id, type: 'qr', target: decodedText.slice(0, 500), verdict, riskScore, details: responsePayload, matchedIndicators });
      await logAudit({ actor: req.user, action: 'scan.qr', targetEntity: 'ScanRecord', targetId: record._id, req, metadata: { verdict } });
    }

    res.status(200).json({ scan: responsePayload, recordId: record?._id || null, verdict, riskScore });
  } catch (error) { next(error); }
};

module.exports = { scanQrCode };

const { isValidUrl } = require('../utils/validators');
const { analyzeUrl } = require('../utils/urlAnalyzer');
const ScanRecord = require('../models/ScanRecord');
const { logAudit } = require('../utils/audit');

const scanUrl = async (req, res, next) => {
  try {
    const { url } = req.body;
    if (!url || !isValidUrl(url)) { res.status(400); throw new Error('A valid http/https URL is required'); }

    const analysis = await analyzeUrl(url);
    const verdict = ['safe', 'suspicious', 'malicious', 'unknown'].includes(analysis.riskLevel) ? analysis.riskLevel : 'unknown';
    const riskScore = Math.max(0, Math.min(100, Number(analysis.score || 0)));

    let record = null;
    if (req.user) {
      record = await ScanRecord.create({
        user: req.user._id,
        type: 'url',
        target: url,
        verdict,
        riskScore,
        details: analysis,
        matchedIndicators: analysis.matchedIndicators || [],
      });
      await logAudit({ actor: req.user, action: 'scan.url', targetEntity: 'ScanRecord', targetId: record._id, req, metadata: { verdict, riskScore } });
    }

    res.status(200).json({ scan: analysis, recordId: record?._id || null, verdict, riskScore });
  } catch (error) { next(error); }
};

module.exports = { scanUrl };

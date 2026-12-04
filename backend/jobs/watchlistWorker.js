const WatchlistMonitor = require('../models/WatchlistMonitor');
const ScanRecord = require('../models/ScanRecord');
const Notification = require('../models/Notification');
const { runBreachLookup } = require('../controllers/emailController');
const { analyzeURL } = require('../utils/urlAnalyzer');
const { getIO } = require('../utils/socket');
const { logAudit } = require('../utils/audit');

async function scanTarget(item) {
  if (item.targetType === 'url') {
    const scan = await analyzeURL(item.targetValue);
    return { verdict: scan.riskLevel, riskScore: scan.score, details: scan };
  }
  const result = await runBreachLookup(item.targetValue, 'auto');
  const verdict = result.breached ? 'breached' : (result.riskLevel === 'safe' ? 'safe' : (['suspicious','malicious','unknown'].includes(result.riskLevel) ? result.riskLevel : 'unknown'));
  const riskScore = verdict === 'breached' ? Math.min(100, 40 + (Number(result.breachCount || 0) * 15)) : verdict === 'safe' ? 0 : 30;
  return { verdict, riskScore, details: result };
}

async function runWatchlistCycle() {
  const now = new Date();
  const due = await WatchlistMonitor.find({ isActive: true }).limit(50);
  for (const item of due) {
    const intervalMs = (item.intervalMinutes || 60) * 60 * 1000;
    if (item.lastCheckedAt && (now - new Date(item.lastCheckedAt)) < intervalMs) continue;
    try {
      const prevVerdict = item.lastVerdict;
      const out = await scanTarget(item);
      item.lastCheckedAt = new Date();
      item.lastStatus = 'checked';
      item.lastVerdict = out.verdict;
      await item.save();

      const record = await ScanRecord.create({ user: item.user, type: item.targetType, target: item.targetValue, verdict: out.verdict, riskScore: out.riskScore, details: out.details, watchlistId: item._id });

      const worsened = ['suspicious', 'malicious', 'breached'].includes(out.verdict) && out.verdict !== prevVerdict;
      if (worsened) {
        const notif = await Notification.create({ user: item.user, title: 'Watchlist threat detected', message: `${item.targetValue} changed to ${out.verdict}`, type: 'alert', metadata: { watchlistId: item._id, scanId: record._id, verdict: out.verdict } });
        const io = getIO();
        if (io) io.to(`user:${item.user.toString()}`).emit('watchlist:alert', { id: notif._id, title: notif.title, message: notif.message, verdict: out.verdict, target: item.targetValue, createdAt: notif.createdAt });
      }

      await logAudit({ actor: { _id: item.user, role: 'system', email: 'watchlist@system' }, action: 'watchlist.scanned', targetEntity: 'WatchlistMonitor', targetId: item._id, metadata: { verdict: out.verdict, riskScore: out.riskScore } });
    } catch (err) {
      item.lastCheckedAt = new Date();
      item.lastStatus = 'error';
      await item.save().catch(() => {});
    }
  }
}

function startWatchlistWorker() {
  const interval = Number(process.env.WATCHLIST_POLL_MS || 60000);
  setInterval(() => { runWatchlistCycle().catch(() => {}); }, interval).unref?.();
  setTimeout(() => { runWatchlistCycle().catch(() => {}); }, 5000).unref?.();
}

module.exports = { startWatchlistWorker, runWatchlistCycle };

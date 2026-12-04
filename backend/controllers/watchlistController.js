const WatchlistMonitor = require('../models/WatchlistMonitor');
const { isValidUrl, isValidEmail } = require('../utils/validators');
const { logAudit } = require('../utils/audit');

const createWatchlistItem = async (req, res, next) => {
  try {
    const { targetType, targetValue, intervalMinutes } = req.body;
    if (!['url', 'email'].includes(targetType)) { res.status(400); throw new Error('targetType must be url or email'); }
    const value = String(targetValue || '').trim();
    if (targetType === 'url' && !isValidUrl(value)) { res.status(400); throw new Error('A valid http/https URL is required'); }
    if (targetType === 'email' && !isValidEmail(value)) { res.status(400); throw new Error('A valid email is required'); }
    const interval = Math.min(10080, Math.max(5, Number(intervalMinutes) || 60));

    const item = await WatchlistMonitor.create({ user: req.user._id, targetType, targetValue: value, intervalMinutes: interval });
    await logAudit({ actor: req.user, action: 'watchlist.create', targetEntity: 'WatchlistMonitor', targetId: item._id, req });
    res.status(201).json({ item });
  } catch (error) { next(error); }
};

const listWatchlist = async (req, res, next) => {
  try {
    const filter = { user: req.user._id };
    if (req.query.targetType) filter.targetType = String(req.query.targetType);
    if (req.query.isActive !== undefined) filter.isActive = req.query.isActive === 'true';
    const items = await WatchlistMonitor.find(filter).sort({ createdAt: -1 }).lean();
    res.status(200).json({ data: items });
  } catch (error) { next(error); }
};

const updateWatchlistItem = async (req, res, next) => {
  try {
    const item = await WatchlistMonitor.findOne({ _id: req.params.id, user: req.user._id });
    if (!item) { res.status(404); throw new Error('Watchlist item not found'); }
    const { targetValue, intervalMinutes, isActive } = req.body;
    if (targetValue !== undefined) {
      const value = String(targetValue).trim();
      if (item.targetType === 'url' && !isValidUrl(value)) { res.status(400); throw new Error('A valid http/https URL is required'); }
      if (item.targetType === 'email' && !isValidEmail(value)) { res.status(400); throw new Error('A valid email is required'); }
      item.targetValue = value;
    }
    if (intervalMinutes !== undefined) item.intervalMinutes = Math.min(10080, Math.max(5, Number(intervalMinutes)));
    if (isActive !== undefined) item.isActive = Boolean(isActive);
    await item.save();
    await logAudit({ actor: req.user, action: 'watchlist.update', targetEntity: 'WatchlistMonitor', targetId: item._id, req });
    res.status(200).json({ item });
  } catch (error) { next(error); }
};

const deleteWatchlistItem = async (req, res, next) => {
  try {
    const item = await WatchlistMonitor.findOne({ _id: req.params.id, user: req.user._id });
    if (!item) { res.status(404); throw new Error('Watchlist item not found'); }
    await item.deleteOne();
    await logAudit({ actor: req.user, action: 'watchlist.delete', targetEntity: 'WatchlistMonitor', targetId: req.params.id, req });
    res.status(200).json({ message: 'Watchlist item deleted' });
  } catch (error) { next(error); }
};

module.exports = { createWatchlistItem, listWatchlist, updateWatchlistItem, deleteWatchlistItem };

const User = require('../models/User');
const ScanRecord = require('../models/ScanRecord');
const IncidentTicket = require('../models/IncidentTicket');
const AuditLog = require('../models/AuditLog');
const WatchlistMonitor = require('../models/WatchlistMonitor');
const { logAudit } = require('../utils/audit');

const getAdminStats = async (req, res, next) => {
  try {
    const [totalUsers, totalScans, totalTickets, openTickets, activeWatchlists, scansByType, scansByVerdict, recentScans] = await Promise.all([
      User.countDocuments(),
      ScanRecord.countDocuments(),
      IncidentTicket.countDocuments(),
      IncidentTicket.countDocuments({ status: { $in: ['open', 'investigating'] } }),
      WatchlistMonitor.countDocuments({ isActive: true }),
      ScanRecord.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }]),
      ScanRecord.aggregate([{ $group: { _id: '$verdict', count: { $sum: 1 } } }]),
      ScanRecord.find().sort({ createdAt: -1 }).limit(10).populate('user', 'name email').lean(),
    ]);

    const typeBreakdown = { url: 0, qr: 0, email: 0 };
    for (const i of scansByType) if (i._id && typeBreakdown[i._id] !== undefined) typeBreakdown[i._id] = i.count;
    const verdictBreakdown = { safe: 0, suspicious: 0, malicious: 0, breached: 0, unknown: 0 };
    for (const i of scansByVerdict) if (i._id && verdictBreakdown[i._id] !== undefined) verdictBreakdown[i._id] = i.count;

    res.status(200).json({
      stats: { totalUsers, totalScans, totalTickets, openTickets, activeWatchlists, scansByType: typeBreakdown, scansByVerdict: verdictBreakdown, recentScans },
    });
  } catch (error) { next(error); }
};

const getUsers = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '20', 10)));
    const skip = (page - 1) * limit;
    const filter = {};
    if (req.query.role) filter.role = String(req.query.role);
    if (req.query.search) filter.$or = [{ name: { $regex: String(req.query.search), $options: 'i' } }, { email: { $regex: String(req.query.search), $options: 'i' } }];
    const [total, data] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter).select('-passwordHash').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ]);
    res.status(200).json({ data, pagination: { total, page, pages: Math.ceil(total / limit) || 1, limit } });
  } catch (error) { next(error); }
};

const updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (req.user._id.toString() === id) { res.status(400); throw new Error('You cannot modify your own account through this endpoint'); }
    const user = await User.findById(id);
    if (!user) { res.status(404); throw new Error('User not found'); }
    const { role, isActive } = req.body;
    if (role !== undefined) {
      const allowed = ['user', 'analyst', 'super_admin'];
      if (!allowed.includes(role)) { res.status(400); throw new Error('Invalid role'); }
      user.role = role;
    }
    if (isActive !== undefined) user.isActive = Boolean(isActive);
    await user.save();
    await logAudit({ actor: req.user, action: 'admin.user.update', targetEntity: 'User', targetId: user._id, req, metadata: { role: user.role, isActive: user.isActive } });
    res.status(200).json({ message: 'User updated', user: user.toSafeObject() });
  } catch (error) { next(error); }
};

const deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (req.user._id.toString() === id) { res.status(400); throw new Error('You cannot delete your own admin account'); }
    const user = await User.findById(id);
    if (!user) { res.status(404); throw new Error('User not found'); }
    await Promise.all([User.deleteOne({ _id: id }), ScanRecord.deleteMany({ user: id })]);
    await logAudit({ actor: req.user, action: 'admin.user.delete', targetEntity: 'User', targetId: id, req });
    res.status(200).json({ message: 'User deleted successfully' });
  } catch (error) { next(error); }
};

const getAuditLogs = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '20', 10)));
    const skip = (page - 1) * limit;
    const filter = {};
    if (req.query.action) filter.action = { $regex: String(req.query.action), $options: 'i' };
    if (req.query.actor) filter.actor = String(req.query.actor);
    const [total, data] = await Promise.all([
      AuditLog.countDocuments(filter),
      AuditLog.find(filter).populate('actor', 'name email role').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ]);
    res.status(200).json({ data, pagination: { total, page, pages: Math.ceil(total / limit) || 1, limit } });
  } catch (error) { next(error); }
};

const getAdminScans = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '15', 10)));
    const skip = (page - 1) * limit;
    const filter = {};
    if (req.query.type) filter.type = String(req.query.type);
    if (req.query.verdict) filter.verdict = String(req.query.verdict);
    if (req.query.search) filter.target = { $regex: String(req.query.search), $options: 'i' };
    const [total, data] = await Promise.all([
      ScanRecord.countDocuments(filter),
      ScanRecord.find(filter).populate('user', 'name email role').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ]);
    res.status(200).json({ data, pagination: { total, page, pages: Math.ceil(total / limit) || 1, limit } });
  } catch (error) { next(error); }
};

module.exports = { getAdminStats, getUsers, updateUser, deleteUser, getAuditLogs, getAdminScans };

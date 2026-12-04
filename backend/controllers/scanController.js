const ScanRecord = require('../models/ScanRecord');
const { logAudit } = require('../utils/audit');

const parsePagination = (req) => {
  const page = Math.max(1, parseInt(req.query.page || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '10', 10)));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
};

const listScans = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req);
    const { type, verdict, search, scope } = req.query;
    const filter = {};

    const isPrivileged = ['analyst', 'super_admin'].includes(req.user.role);
    if (!(isPrivileged && scope === 'all')) filter.user = req.user._id;
    if (type) filter.type = String(type);
    if (verdict) filter.verdict = String(verdict);
    if (search) filter.target = { $regex: String(search), $options: 'i' };

    const [total, data] = await Promise.all([
      ScanRecord.countDocuments(filter),
      ScanRecord.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('user', 'name email role').lean(),
    ]);

    res.status(200).json({
      data,
      pagination: { total, page, pages: Math.ceil(total / limit) || 1, limit },
    });
  } catch (error) { next(error); }
};

const getScanById = async (req, res, next) => {
  try {
    const scan = await ScanRecord.findById(req.params.id).populate('user', 'name email role').populate('matchedIndicators');
    if (!scan) { res.status(404); throw new Error('Scan not found'); }
    const isOwner = scan.user && scan.user._id.toString() === req.user._id.toString();
    const isPrivileged = ['analyst', 'super_admin'].includes(req.user.role);
    if (!isOwner && !isPrivileged) { res.status(403); throw new Error('Forbidden'); }
    res.status(200).json({ scan });
  } catch (error) { next(error); }
};

const deleteScan = async (req, res, next) => {
  try {
    const scan = await ScanRecord.findById(req.params.id);
    if (!scan) { res.status(404); throw new Error('Scan not found'); }
    const isOwner = scan.user && scan.user.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'super_admin';
    if (!isOwner && !isAdmin) { res.status(403); throw new Error('Forbidden'); }
    await scan.deleteOne();
    await logAudit({ actor: req.user, action: 'scan.delete', targetEntity: 'ScanRecord', targetId: req.params.id, req });
    res.status(200).json({ message: 'Scan deleted' });
  } catch (error) { next(error); }
};

module.exports = { listScans, getScanById, deleteScan };

const ThreatIndicator = require('../models/ThreatIndicator');
const { logAudit } = require('../utils/audit');
const { emitToRole } = require('../utils/socket');

const listIndicators = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.active !== undefined) filter.isActive = req.query.active === 'true';
    if (req.query.indicatorType) filter.indicatorType = String(req.query.indicatorType);
    const data = await ThreatIndicator.find(filter).populate('createdBy', 'name email role').sort({ createdAt: -1 }).lean();
    res.status(200).json({ data });
  } catch (error) { next(error); }
};

const createIndicator = async (req, res, next) => {
  try {
    const { pattern, indicatorType, severity, description, isActive } = req.body;
    if (!pattern || !indicatorType) { res.status(400); throw new Error('pattern and indicatorType are required'); }
    const doc = await ThreatIndicator.create({
      pattern: String(pattern).trim().toLowerCase(),
      indicatorType,
      severity: severity || 'medium',
      description: String(description || '').trim(),
      isActive: isActive !== undefined ? Boolean(isActive) : true,
      createdBy: req.user._id,
    });
    await logAudit({ actor: req.user, action: 'indicator.create', targetEntity: 'ThreatIndicator', targetId: doc._id, req });
    emitToRole('super_admin', 'threat:indicator', { action: 'created', indicator: doc });
    emitToRole('analyst', 'threat:indicator', { action: 'created', indicator: doc });
    res.status(201).json({ indicator: doc });
  } catch (error) { next(error); }
};

const updateIndicator = async (req, res, next) => {
  try {
    const doc = await ThreatIndicator.findById(req.params.id);
    if (!doc) { res.status(404); throw new Error('Indicator not found'); }
    const { pattern, indicatorType, severity, description, isActive } = req.body;
    if (pattern !== undefined) doc.pattern = String(pattern).trim().toLowerCase();
    if (indicatorType !== undefined) doc.indicatorType = indicatorType;
    if (severity !== undefined) doc.severity = severity;
    if (description !== undefined) doc.description = String(description).trim();
    if (isActive !== undefined) doc.isActive = Boolean(isActive);
    await doc.save();
    await logAudit({ actor: req.user, action: 'indicator.update', targetEntity: 'ThreatIndicator', targetId: doc._id, req });
    emitToRole('super_admin', 'threat:indicator', { action: 'updated', indicator: doc });
    res.status(200).json({ indicator: doc });
  } catch (error) { next(error); }
};

const deleteIndicator = async (req, res, next) => {
  try {
    const doc = await ThreatIndicator.findById(req.params.id);
    if (!doc) { res.status(404); throw new Error('Indicator not found'); }
    await doc.deleteOne();
    await logAudit({ actor: req.user, action: 'indicator.delete', targetEntity: 'ThreatIndicator', targetId: req.params.id, req });
    emitToRole('super_admin', 'threat:indicator', { action: 'deleted', id: req.params.id });
    res.status(200).json({ message: 'Indicator deleted' });
  } catch (error) { next(error); }
};

module.exports = { listIndicators, createIndicator, updateIndicator, deleteIndicator };

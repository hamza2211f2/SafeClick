const AuditLog = require('../models/AuditLog');

const logAudit = async ({ actor, action, targetEntity = '', targetId = '', metadata = {}, req }) => {
  try {
    await AuditLog.create({
      actor: actor?._id || actor || null,
      action,
      targetEntity,
      targetId: targetId ? String(targetId) : '',
      metadata,
      ip: req?.ip || req?.headers?.['x-forwarded-for'] || '',
    });
  } catch (err) {
    console.error('Audit log failed:', err.message);
  }
};

module.exports = { logAudit };

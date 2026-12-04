const mongoose = require('mongoose');

const threatIndicatorSchema = new mongoose.Schema(
  {
    pattern: { type: String, required: true, trim: true },
    indicatorType: { type: String, enum: ['domain', 'keyword', 'tld', 'ip'], required: true, index: true },
    severity: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
    description: { type: String, default: '' },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

threatIndicatorSchema.index({ pattern: 1, indicatorType: 1 }, { unique: true });

module.exports = mongoose.model('ThreatIndicator', threatIndicatorSchema);

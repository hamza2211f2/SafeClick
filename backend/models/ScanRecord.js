const mongoose = require('mongoose');

const scanRecordSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    type: { type: String, enum: ['url', 'qr', 'email'], required: true, index: true },
    target: { type: String, required: true, trim: true },
    verdict: {
      type: String,
      enum: ['safe', 'suspicious', 'malicious', 'breached', 'unknown'],
      default: 'unknown',
      index: true,
    },
    riskScore: { type: Number, min: 0, max: 100, default: 0 },
    details: { type: mongoose.Schema.Types.Mixed, required: true },
    matchedIndicators: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ThreatIndicator' }],
  },
  { timestamps: true }
);

scanRecordSchema.index({ createdAt: -1 });
scanRecordSchema.index({ user: 1, createdAt: -1 });
scanRecordSchema.index({ type: 1, verdict: 1, createdAt: -1 });

module.exports = mongoose.model('ScanRecord', scanRecordSchema);

const mongoose = require('mongoose');

const scanSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['url', 'qr', 'email'],
      required: true,
    },
    target: {
      type: String,
      required: true,
      trim: true,
    },
    // Normalized result payload; structure depends on scan type.
    result: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    riskLevel: {
      type: String,
      enum: ['safe', 'low', 'medium', 'high', 'critical', 'suspicious', 'malicious', 'unknown'],
      default: 'unknown',
    },
    status: {
      type: String,
      enum: ['completed', 'failed', 'insufficient_evidence'],
      default: 'completed',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Scan', scanSchema);

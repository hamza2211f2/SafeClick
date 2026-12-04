const mongoose = require('mongoose');

const watchlistMonitorSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    targetType: { type: String, enum: ['url', 'email'], required: true },
    targetValue: { type: String, required: true, trim: true },
    intervalMinutes: { type: Number, default: 60, min: 5, max: 10080 },
    lastCheckedAt: { type: Date, default: null },
    lastStatus: { type: String, default: 'pending' },
    lastVerdict: { type: String, default: 'unknown' },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

watchlistMonitorSchema.index({ user: 1, createdAt: -1 });
watchlistMonitorSchema.index({ isActive: 1, lastCheckedAt: 1 });
module.exports = mongoose.model('WatchlistMonitor', watchlistMonitorSchema);

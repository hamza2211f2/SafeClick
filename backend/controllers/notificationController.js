const Notification = require('../models/Notification');

const listNotifications = async (req, res, next) => {
  try {
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit || '20', 10)));
    const filter = { user: req.user._id };
    if (req.query.unread === 'true') filter.isRead = false;
    const [data, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).limit(limit).lean(),
      Notification.countDocuments({ user: req.user._id, isRead: false }),
    ]);
    res.status(200).json({ data, unreadCount });
  } catch (error) { next(error); }
};

const markRead = async (req, res, next) => {
  try {
    const doc = await Notification.findOne({ _id: req.params.id, user: req.user._id });
    if (!doc) { res.status(404); throw new Error('Notification not found'); }
    doc.isRead = true;
    await doc.save();
    res.status(200).json({ notification: doc });
  } catch (error) { next(error); }
};

const markAllRead = async (req, res, next) => {
  try {
    await Notification.updateMany({ user: req.user._id, isRead: false }, { isRead: true });
    res.status(200).json({ message: 'All notifications marked as read' });
  } catch (error) { next(error); }
};

module.exports = { listNotifications, markRead, markAllRead };

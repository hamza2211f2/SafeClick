const Notification = require('../models/Notification');
const { emitToUser } = require('./socket');

const createNotification = async ({ user, title, message, type = 'info', metadata = {} }) => {
  const doc = await Notification.create({ user, title, message, type, metadata });
  emitToUser(user, 'notification:new', {
    id: doc._id.toString(),
    title: doc.title,
    message: doc.message,
    type: doc.type,
    isRead: doc.isRead,
    metadata: doc.metadata,
    createdAt: doc.createdAt,
  });
  return doc;
};

module.exports = { createNotification };

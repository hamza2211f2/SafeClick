const Scan = require('../models/Scan');

// GET /api/history
const getUserHistory = async (req, res, next) => {
  try {
    const scans = await Scan.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(100);

    res.status(200).json({ scans });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/history/:id
const deleteHistoryItem = async (req, res, next) => {
  try {
    const scan = await Scan.findOne({ _id: req.params.id, user: req.user._id });

    if (!scan) {
      res.status(404);
      throw new Error('Scan history item not found');
    }

    await scan.deleteOne();
    res.status(200).json({ message: 'Scan history item deleted' });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getUserHistory,
  deleteHistoryItem,
};

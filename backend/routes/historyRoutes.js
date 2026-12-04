const express = require('express');
const { getUserHistory, deleteHistoryItem } = require('../controllers/historyController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', protect, getUserHistory);
router.delete('/:id', protect, deleteHistoryItem);

module.exports = router;

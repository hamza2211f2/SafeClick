const express = require('express');
const authRoutes = require('./authRoutes');
const scanRoutes = require('./scanRoutes');
const ticketRoutes = require('./ticketRoutes');
const watchlistRoutes = require('./watchlistRoutes');
const indicatorRoutes = require('./indicatorRoutes');
const notificationRoutes = require('./notificationRoutes');
const adminRoutes = require('./adminRoutes');

const router = express.Router();
router.use('/auth', authRoutes);
router.use('/scans', scanRoutes);
router.use('/tickets', ticketRoutes);
router.use('/watchlist', watchlistRoutes);
router.use('/indicators', indicatorRoutes);
router.use('/notifications', notificationRoutes);
router.use('/admin', adminRoutes);

module.exports = router;

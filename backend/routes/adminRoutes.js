const express = require('express');
const {
  getAdminStats,
  getUsers,
  deleteUser,
  updateUserRole,
  getSuspiciousScans,
} = require('../controllers/adminController');
const { protect, adminOnly } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect, adminOnly);

router.get('/stats', getAdminStats);
router.get('/users', getUsers);
router.delete('/users/:id', deleteUser);
router.patch('/users/:id/role', updateUserRole);
router.get('/suspicious', getSuspiciousScans);

module.exports = router;

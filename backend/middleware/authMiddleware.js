const jwt = require('jsonwebtoken');
const User = require('../models/User');

const getAccessSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not configured');
  return secret;
};

const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
    if (!token) {
      res.status(401);
      throw new Error('Not authorized, missing token');
    }
    const decoded = jwt.verify(token, getAccessSecret());
    const user = await User.findById(decoded.id);
    if (!user) { res.status(401); throw new Error('Not authorized, user not found'); }
    if (!user.isActive) { res.status(403); throw new Error('Account is deactivated'); }
    req.user = user;
    next();
  } catch (error) {
    if (res.statusCode === 200) res.status(401);
    next(error);
  }
};

const optionalAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return next();
  return protect(req, res, next);
};

const authorizeRoles = (...roles) => (req, res, next) => {
  if (!req.user) { res.status(401); return next(new Error('Not authorized')); }
  if (!roles.includes(req.user.role)) { res.status(403); return next(new Error('Forbidden: insufficient role')); }
  return next();
};

const adminOnly = authorizeRoles('super_admin');

module.exports = { protect, optionalAuth, authorizeRoles, adminOnly };

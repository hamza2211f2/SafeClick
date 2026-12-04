const User = require('../models/User');
const { signAccessToken, createRefreshToken, rotateRefreshToken, revokeRefreshToken, setRefreshCookie, clearRefreshCookie } = require('../utils/tokenUtils');
const { logAudit } = require('../utils/audit');

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
const isStrongPassword = (password) => typeof password === 'string' && /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/.test(password);

const authPayload = (user, accessToken) => ({ token: accessToken, accessToken, user: user.toSafeObject() });

const register = async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!name || !email || !password) { res.status(400); throw new Error('Name, email, and password are required'); }
    if (name.length < 2 || name.length > 100) { res.status(400); throw new Error('Name must be between 2 and 100 characters'); }
    if (!isValidEmail(email)) { res.status(400); throw new Error('A valid email address is required'); }
    if (!isStrongPassword(password)) { res.status(400); throw new Error('Password must be at least 8 characters and include uppercase, lowercase, number, and special character'); }

    const existing = await User.findOne({ email });
    if (existing) { res.status(409); throw new Error('An account with this email already exists'); }

    const passwordHash = await User.hashPassword(password);
    const user = await User.create({ name, email, passwordHash, role: 'user' });
    const accessToken = signAccessToken(user);
    const { transport } = await createRefreshToken(user, req.ip);
    setRefreshCookie(res, transport);
    await logAudit({ actor: user, action: 'auth.register', targetEntity: 'User', targetId: user._id, req });
    res.status(201).json({ message: 'Registration successful', ...authPayload(user, accessToken) });
  } catch (error) { next(error); }
};

const login = async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!email || !password) { res.status(400); throw new Error('Email and password are required'); }

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) { res.status(401); throw new Error('Invalid email or password'); }
    if (!user.isActive) { res.status(403); throw new Error('Account is deactivated'); }

    const ok = await user.matchPassword(password);
    if (!ok) { res.status(401); throw new Error('Invalid email or password'); }

    user.lastLogin = new Date();
    await user.save();
    const accessToken = signAccessToken(user);
    const { transport } = await createRefreshToken(user, req.ip);
    setRefreshCookie(res, transport);
    await logAudit({ actor: user, action: 'auth.login', targetEntity: 'User', targetId: user._id, req });
    res.status(200).json({ message: 'Login successful', ...authPayload(user, accessToken) });
  } catch (error) { next(error); }
};

const refresh = async (req, res, next) => {
  try {
    const transport = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!transport) { res.status(401); throw new Error('Refresh token missing'); }
    const { user, newTransport } = await rotateRefreshToken(transport, req.ip);
    const accessToken = signAccessToken(user);
    setRefreshCookie(res, newTransport);
    res.status(200).json({ message: 'Token refreshed', token: accessToken, accessToken, user: user.toSafeObject() });
  } catch (error) { next(error); }
};

const logout = async (req, res, next) => {
  try {
    const transport = req.cookies?.refreshToken || req.body?.refreshToken;
    await revokeRefreshToken(transport, req.ip);
    clearRefreshCookie(res);
    if (req.user) await logAudit({ actor: req.user, action: 'auth.logout', targetEntity: 'User', targetId: req.user._id, req });
    res.status(200).json({ message: 'Logged out successfully' });
  } catch (error) { next(error); }
};

const getMe = async (req, res, next) => {
  try { res.status(200).json({ user: req.user.toSafeObject() }); } catch (error) { next(error); }
};

const updateProfile = async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name || name.length < 2 || name.length > 100) { res.status(400); throw new Error('Name must be between 2 and 100 characters'); }
    req.user.name = name;
    await req.user.save();
    await logAudit({ actor: req.user, action: 'user.profile.update', targetEntity: 'User', targetId: req.user._id, req });
    res.status(200).json({ message: 'Profile updated successfully', user: req.user.toSafeObject() });
  } catch (error) { next(error); }
};

const updatePassword = async (req, res, next) => {
  try {
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');
    if (!currentPassword || !newPassword) { res.status(400); throw new Error('Current password and new password are required'); }
    if (!isStrongPassword(newPassword)) { res.status(400); throw new Error('New password must be at least 8 characters and include uppercase, lowercase, number, and special character'); }
    if (currentPassword === newPassword) { res.status(400); throw new Error('New password must be different from current password'); }
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user) { res.status(404); throw new Error('User not found'); }
    const ok = await user.matchPassword(currentPassword);
    if (!ok) { res.status(401); throw new Error('Current password is incorrect'); }
    user.passwordHash = await User.hashPassword(newPassword);
    await user.save();
    await logAudit({ actor: req.user, action: 'user.password.update', targetEntity: 'User', targetId: req.user._id, req });
    res.status(200).json({ message: 'Password updated successfully' });
  } catch (error) { next(error); }
};

module.exports = { register, login, refresh, logout, getMe, updateProfile, updatePassword };

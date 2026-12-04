const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const RefreshToken = require('../models/RefreshToken');

const ACCESS_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '15m';
const REFRESH_DAYS = Number(process.env.REFRESH_TOKEN_DAYS || 7);

const getAccessSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not configured');
  return secret;
};

const getRefreshSecret = () => process.env.JWT_REFRESH_SECRET || `${getAccessSecret()}_refresh`;

const signAccessToken = (user) =>
  jwt.sign({ id: user._id.toString(), role: user.role }, getAccessSecret(), { expiresIn: ACCESS_EXPIRES_IN });

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const generateRefreshTokenString = () => crypto.randomBytes(48).toString('hex');

const refreshCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/api/v1/auth',
  maxAge: REFRESH_DAYS * 24 * 60 * 60 * 1000,
});

const createRefreshToken = async (user, ip = '') => {
  const token = generateRefreshTokenString();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + REFRESH_DAYS * 24 * 60 * 60 * 1000);
  const doc = await RefreshToken.create({ user: user._id, tokenHash, expiresAt, createdByIp: ip });
  // Sign a JWT wrapping the raw token for transport? Or just send raw token. Raw token is fine as cookie value; we hash in DB.
  const transport = jwt.sign({ tid: doc._id.toString(), t: token }, getRefreshSecret(), { expiresIn: `${REFRESH_DAYS}d` });
  return { transport, doc };
};

const verifyRefreshTransport = (transport) => jwt.verify(transport, getRefreshSecret());

const rotateRefreshToken = async (transport, ip = '') => {
  let payload;
  try {
    payload = verifyRefreshTransport(transport);
  } catch {
    const err = new Error('Invalid refresh token');
    err.statusCode = 401;
    throw err;
  }
  const tokenHash = hashToken(payload.t);
  const existing = await RefreshToken.findOne({ _id: payload.tid, tokenHash }).populate('user');
  if (!existing || !existing.user) { const e = new Error('Refresh token not found'); e.statusCode = 401; throw e; }
  if (existing.revokedAt) {
    // token reuse - revoke all user's tokens
    await RefreshToken.updateMany({ user: existing.user._id, revokedAt: null }, { revokedAt: new Date(), revokedByIp: ip });
    const e = new Error('Refresh token reuse detected. Please log in again.'); e.statusCode = 401; throw e;
  }
  if (existing.expiresAt.getTime() < Date.now()) { const e = new Error('Refresh token expired'); e.statusCode = 401; throw e; }
  if (!existing.user.isActive) { const e = new Error('Account is deactivated'); e.statusCode = 403; throw e; }

  const { transport: newTransport, doc: newDoc } = await createRefreshToken(existing.user, ip);
  existing.revokedAt = new Date();
  existing.revokedByIp = ip;
  existing.replacedByToken = newDoc.tokenHash;
  await existing.save();
  return { user: existing.user, newTransport };
};

const revokeRefreshToken = async (transport, ip = '') => {
  if (!transport) return;
  try {
    const payload = verifyRefreshTransport(transport);
    const tokenHash = hashToken(payload.t);
    const existing = await RefreshToken.findOne({ _id: payload.tid, tokenHash });
    if (existing && !existing.revokedAt) {
      existing.revokedAt = new Date();
      existing.revokedByIp = ip;
      await existing.save();
    }
  } catch {
    // ignore invalid tokens on logout
  }
};

const setRefreshCookie = (res, transport) => {
  res.cookie('refreshToken', transport, refreshCookieOptions());
};

const clearRefreshCookie = (res) => {
  res.clearCookie('refreshToken', { ...refreshCookieOptions(), maxAge: 0 });
};

module.exports = {
  signAccessToken,
  createRefreshToken,
  rotateRefreshToken,
  revokeRefreshToken,
  setRefreshCookie,
  clearRefreshCookie,
  refreshCookieOptions,
};

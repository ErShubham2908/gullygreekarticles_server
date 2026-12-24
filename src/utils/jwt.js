const jwt = require('jsonwebtoken');

function getJwtSecret() {
  return process.env.JWT_SECRET || 'inkspire-dev-secret-change-me';
}

function signToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
    },
    getJwtSecret(),
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    }
  );
}

function verifyToken(token) {
  return jwt.verify(token, getJwtSecret());
}

function getCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    path: '/',
  };
}

function attachAuthCookie(res, token) {
  res.cookie('inkspire_token', token, getCookieOptions());
}

function clearAuthCookie(res) {
  res.clearCookie('inkspire_token', { ...getCookieOptions(), maxAge: 0 });
}

module.exports = {
  signToken,
  verifyToken,
  attachAuthCookie,
  clearAuthCookie,
};

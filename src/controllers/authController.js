const User = require('../models/User');
const { signToken, attachAuthCookie, clearAuthCookie } = require('../utils/jwt');

async function register(req, res, next) {
  try {
    const { name, email, password, role, bio } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    // Never allow public self-registration as admin
    const safeRole = role === 'superuser' ? 'superuser' : 'user';
    const passwordHash = await User.hashPassword(password);

    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash,
      role: safeRole,
      bio: bio ? String(bio).trim().slice(0, 300) : '',
    });

    const token = signToken(user);
    attachAuthCookie(res, token);

    return res.status(201).json({
      token,
      user: user.toSafeObject(),
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

    if (!user || !user.isActive) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const token = signToken(user);
    attachAuthCookie(res, token);

    return res.json({
      token,
      user: user.toSafeObject(),
    });
  } catch (err) {
    return next(err);
  }
}

function logout(_req, res) {
  clearAuthCookie(res);
  return res.json({ message: 'Logged out successfully.' });
}

async function getMe(req, res) {
  return res.json({ user: req.user.toSafeObject() });
}

module.exports = {
  register,
  login,
  logout,
  getMe,
};

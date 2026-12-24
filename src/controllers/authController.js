const { OAuth2Client } = require('google-auth-library');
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
      authProvider: 'local',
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

    if (!user.passwordHash && user.authProvider === 'google') {
      return res.status(400).json({
        message: 'This account uses Google Sign-In. Please click "Continue with Google".',
      });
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

async function googleLogin(req, res, next) {
  try {
    const { credential, role } = req.body || {};
    if (!credential) {
      return res.status(400).json({ message: 'Google credential token is required.' });
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      return res.status(503).json({
        message: 'Google Sign-In is not configured yet. Please set GOOGLE_CLIENT_ID on the server.',
      });
    }

    const client = new OAuth2Client(clientId);
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: clientId,
    });
    const payload = ticket.getPayload();

    if (!payload || !payload.email || !payload.email_verified) {
      return res.status(401).json({ message: 'Unable to verify your Google account email.' });
    }

    const normalizedEmail = String(payload.email).trim().toLowerCase();
    const googleId = payload.sub;
    const displayName = payload.name || normalizedEmail.split('@')[0];
    const avatar = payload.picture || null;

    let user = await User.findOne({ $or: [{ googleId }, { email: normalizedEmail }] });

    if (user) {
      if (!user.isActive) {
        return res.status(401).json({ message: 'This account has been deactivated.' });
      }
      let changed = false;
      if (!user.googleId) {
        user.googleId = googleId;
        changed = true;
      }
      if (!user.avatar && avatar) {
        user.avatar = avatar;
        changed = true;
      }
      if (changed) await user.save();
    } else {
      const safeRole = role === 'superuser' ? 'superuser' : 'user';
      user = await User.create({
        name: displayName,
        email: normalizedEmail,
        googleId,
        authProvider: 'google',
        avatar,
        role: safeRole,
      });
    }

    const token = signToken(user);
    attachAuthCookie(res, token);

    return res.json({
      token,
      user: user.toSafeObject(),
    });
  } catch (err) {
    console.error('Google Sign-In verification error:', err.message);
    return res.status(401).json({ message: 'Invalid or expired Google sign-in token.' });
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
  googleLogin,
  logout,
  getMe,
};

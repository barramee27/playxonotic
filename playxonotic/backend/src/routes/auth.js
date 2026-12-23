const express = require('express');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const User = require('../models/User');
const auth = require('../middleware/auth');

const router = express.Router();

// Strict brute-force rate limit ONLY on login & signup (not on /me, /stats, /increment-games)
const credentialsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many attempts, please try again in a few minutes' },
  validate: { xForwardedForHeader: false },
});

const generateToken = (userId) => {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '7d' });
};

// Lightweight 30s cache for highestEver leaderboard query
let cachedHighestEver = null;
let cachedHighestAt = 0;

async function getHighestGamesPlayed(minCandidate = 0) {
  const now = Date.now();
  if (cachedHighestEver !== null && now - cachedHighestAt < 30_000) {
    if (minCandidate > cachedHighestEver) {
      cachedHighestEver = minCandidate;
      cachedHighestAt = now;
    }
    return cachedHighestEver;
  }
  const top = await User.findOne().sort({ gamesPlayed: -1 }).select('gamesPlayed').lean();
  cachedHighestEver = Math.max(minCandidate, top ? top.gamesPlayed : 0);
  cachedHighestAt = now;
  return cachedHighestEver;
}

// POST /api/auth/signup
router.post('/signup', credentialsLimiter, async (req, res) => {
  try {
    const rawUsername = req.body?.username;
    const rawEmail = req.body?.email;
    const password = req.body?.password;

    if (typeof rawUsername !== 'string' || typeof rawEmail !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Username, email, and password are required' });
    }

    const username = rawUsername.trim();
    const email = rawEmail.trim().toLowerCase();

    if (!username || !email || !password) {
      return res.status(400).json({ error: 'Username, email, and password are required' });
    }

    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 6 and 128 characters' });
    }

    const existingUser = await User.findOne({ $or: [{ email }, { username }] }).select('email username').lean();
    if (existingUser) {
      if (existingUser.email === email) {
        return res.status(400).json({ error: 'Email already registered' });
      }
      return res.status(400).json({ error: 'Username already taken' });
    }

    const user = new User({ username, email, passwordHash: password });
    await user.save();

    const token = generateToken(user._id);

    res.status(201).json({
      message: 'Account created successfully',
      token,
      user: user.toPublicJSON(),
    });
  } catch (err) {
    if (err.code === 11000) {
      const field = err.keyPattern?.email ? 'Email already registered' : 'Username already taken';
      return res.status(400).json({ error: field });
    }
    if (err.name === 'ValidationError') {
      const messages = Object.values(err.errors).map((e) => e.message);
      return res.status(400).json({ error: messages[0] });
    }
    console.error('Signup error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/auth/login
router.post('/login', credentialsLimiter, async (req, res) => {
  try {
    const rawEmail = req.body?.email;
    const password = req.body?.password;

    if (typeof rawEmail !== 'string' || typeof password !== 'string' || !rawEmail.trim() || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const email = rawEmail.trim().toLowerCase();
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const now = new Date();
    user.lastLogin = now;
    await User.updateOne({ _id: user._id }, { $set: { lastLogin: now } });

    const token = generateToken(user._id);

    res.json({
      message: 'Login successful',
      token,
      user: user.toPublicJSON(),
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/auth/me
router.get('/me', auth, async (req, res) => {
  res.json({ user: req.user.toPublicJSON() });
});

// POST /api/auth/increment-games
router.post('/increment-games', auth, async (req, res) => {
  try {
    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $inc: { gamesPlayed: 1 } },
      { returnDocument: 'after', projection: { gamesPlayed: 1 } }
    ).lean();

    const gamesPlayed = updated ? updated.gamesPlayed : (req.user.gamesPlayed || 0) + 1;
    const highestGamesPlayed = await getHighestGamesPlayed(gamesPlayed);

    res.json({
      gamesPlayed,
      highestEver: highestGamesPlayed,
    });
  } catch (err) {
    console.error('Increment games error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/auth/stats
router.get('/stats', auth, async (req, res) => {
  try {
    const highestGamesPlayed = await getHighestGamesPlayed();
    res.json({
      highestEver: highestGamesPlayed,
    });
  } catch (err) {
    console.error('Stats error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;

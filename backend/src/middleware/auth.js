const crypto = require('crypto');
const User = require('../models/User');
const apollo = require('../services/apolloService');

// Short-lived cache of Apollo verification results, keyed by token hash, to avoid
// calling Apollo (and hitting its rate limit) on every API request.
const verifyCache = new Map();
const cacheTtlMs = () => {
  const ttl = parseInt(process.env.APOLLO_VERIFY_CACHE_MS, 10);
  return Number.isNaN(ttl) ? 60000 : ttl;
};

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const verifyWithApollo = async (token) => {
  const key = hashToken(token);
  const now = Date.now();
  const cached = verifyCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.result;
  }

  const result = await apollo.verifyToken(token);

  if (result && result.valid) {
    const tokenExpiresAt = result.exp ? result.exp * 1000 : now;
    const expiresAt = Math.min(now + cacheTtlMs(), tokenExpiresAt);
    if (expiresAt > now) {
      if (verifyCache.size > 1000) {
        for (const [k, v] of verifyCache) {
          if (v.expiresAt <= now) verifyCache.delete(k);
        }
      }
      verifyCache.set(key, { result, expiresAt });
    }
  } else {
    verifyCache.delete(key);
  }

  return result;
};

const unauthorized = (res, message = 'Your Apollo session has expired. Please sign in again.') =>
  res.status(401).json({ success: false, message });

// Protect routes - every request must carry a valid Apollo SSO access token
const protect = async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

  if (!token) {
    return unauthorized(res, 'Not authorized, no token');
  }

  if (!apollo.isEnabled()) {
    return res.status(503).json({
      success: false,
      message: 'Apollo SSO is not configured. Please contact your administrator.'
    });
  }

  let result;
  try {
    result = await verifyWithApollo(token);
  } catch (err) {
    if (!(err instanceof apollo.ApolloError)) return next(err);
    if (err.status === undefined || err.status >= 500 || err.status === 429) {
      return res.status(503).json({
        success: false,
        message: 'Apollo SSO is currently unavailable. Please try again later.'
      });
    }
    return unauthorized(res);
  }

  if (!result || !result.valid || result.client_id !== process.env.APOLLO_CLIENT_ID) {
    return unauthorized(res);
  }

  try {
    const user = await User.findOne({ apolloId: result.sub });
    if (!user || !user.isActive) {
      return unauthorized(res, 'Not authorized, please sign in with Apollo');
    }

    // Keep the CRM role in sync with the roles currently assigned in Apollo
    const role = apollo.mapRole(result.roles);
    if (user.role !== role) {
      user.role = role;
      await user.save();
    }

    req.user = user;
    req.apollo = result;
    next();
  } catch (err) {
    next(err);
  }
};

// Grant access to specific roles
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `User role ${req.user.role} is not authorized to access this route`
      });
    }
    next();
  };
};

const clearVerifyCache = () => verifyCache.clear();

module.exports = {
  protect,
  authorize,
  clearVerifyCache
};

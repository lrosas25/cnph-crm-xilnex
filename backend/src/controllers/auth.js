const { validationResult } = require('express-validator');
const User = require('../models/User');
const asyncHandler = require('../middleware/asyncHandler');
const apollo = require('../services/apolloService');

// Creates or updates the local CRM user that mirrors an Apollo SSO account.
const upsertApolloUser = async (apolloData) => {
  const apolloUser = apolloData.user || {};
  const email = String(apolloUser.email || '').trim().toLowerCase();

  if (!apolloUser.id || !email) {
    throw new apollo.ApolloError('Your Apollo account has no email address. Please contact your administrator.', 403);
  }

  let user = await User.findOne({ apolloId: apolloUser.id });
  if (!user) {
    // Link an existing local account with the same email, if any
    user = await User.findOne({ email });
  }
  if (!user) {
    user = new User({ email });
  }

  const fullName = [apolloUser.firstname, apolloUser.lastname]
    .filter(Boolean)
    .join(' ')
    .trim();

  user.set({
    name: (fullName || apolloUser.username || email).slice(0, 50),
    email,
    authProvider: 'apollo',
    apolloId: apolloUser.id,
    apolloUsername: apolloUser.username,
    apolloDepartment: apolloUser.department,
    apolloRoles: (apolloData.roles || []).map((r) => r.name).filter(Boolean),
    role: apollo.mapRole(apolloData.roles),
    lastLogin: new Date()
  });
  // Apollo is the only credential store; drop any legacy local password
  user.password = undefined;

  await user.save();
  // Tokens are no longer stored server-side; remove any left over from earlier versions
  await User.collection.updateOne({ _id: user._id }, { $unset: { apolloRefreshToken: '' } });
  return user;
};

const toUserResponse = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  department: user.department,
  apolloUsername: user.apolloUsername
});

const apolloFailure = (res, err) => {
  if (err.status === undefined || err.status >= 500) {
    return res.status(503).json({
      success: false,
      message: 'Apollo SSO is currently unavailable. Please try again later.'
    });
  }
  return res.status(err.status).json({ success: false, message: err.message });
};

const apolloNotConfigured = (res) =>
  res.status(503).json({
    success: false,
    message: 'Apollo SSO is not configured. Please contact your administrator.'
  });

// @desc    Login user via Apollo SSO; returns Apollo's access and refresh tokens
// @route   POST /api/auth/login
// @access  Public
const login = asyncHandler(async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  if (!apollo.isEnabled()) {
    return apolloNotConfigured(res);
  }

  const identifier = String(req.body.username || req.body.email || '').trim();
  const { password } = req.body;

  let apolloData;
  let user;
  try {
    apolloData = await apollo.login(identifier, password);
    user = await upsertApolloUser(apolloData);
  } catch (err) {
    if (!(err instanceof apollo.ApolloError)) throw err;
    return apolloFailure(res, err);
  }

  if (!user.isActive) {
    return res.status(403).json({ success: false, message: 'Your CRM account is disabled.' });
  }

  res.status(200).json({
    success: true,
    token: apolloData.token,
    refreshToken: apolloData.refresh_token,
    expiresIn: apolloData.expires_in,
    data: toUserResponse(user)
  });
});

// @desc    Exchange an Apollo refresh token for a new Apollo access token
// @route   POST /api/auth/refresh
// @access  Public
const refresh = asyncHandler(async (req, res, next) => {
  const refreshToken = String(req.body.refreshToken || '').trim();
  if (!refreshToken) {
    return res.status(400).json({ success: false, message: 'refreshToken is required' });
  }

  if (!apollo.isEnabled()) {
    return apolloNotConfigured(res);
  }

  try {
    const data = await apollo.refresh(refreshToken);
    res.status(200).json({ success: true, token: data.token, expiresIn: data.expires_in });
  } catch (err) {
    if (!(err instanceof apollo.ApolloError)) throw err;
    if (err.status === undefined || err.status >= 500) {
      return apolloFailure(res, err);
    }
    // Expired/invalid refresh token, deactivated account or revoked assignment
    res.status(401).json({
      success: false,
      message: 'Your Apollo session has expired. Please sign in again.'
    });
  }
});

// @desc    Log user out (Apollo tokens are discarded client-side)
// @route   POST /api/auth/logout
// @access  Public
const logout = asyncHandler(async (req, res, next) => {
  res.status(200).json({
    success: true,
    message: 'User logged out successfully'
  });
});

// @desc    Get current logged in user (token already verified with Apollo by `protect`)
// @route   GET /api/auth/me
// @access  Private
const getMe = asyncHandler(async (req, res, next) => {
  res.status(200).json({
    success: true,
    data: req.user
  });
});

// @desc    Update user details (name/email are owned by Apollo)
// @route   PUT /api/auth/updatedetails
// @access  Private
const updateDetails = asyncHandler(async (req, res, next) => {
  const user = await User.findByIdAndUpdate(req.user.id, { phone: req.body.phone }, {
    new: true,
    runValidators: true
  });

  res.status(200).json({
    success: true,
    data: user
  });
});

module.exports = {
  login,
  refresh,
  logout,
  getMe,
  updateDetails
};

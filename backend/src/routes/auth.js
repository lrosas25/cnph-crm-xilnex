const express = require('express');
const { body } = require('express-validator');
const {
  login,
  refresh,
  getMe,
  updateDetails,
  logout
} = require('../controllers/auth');

const { protect } = require('../middleware/auth');

const router = express.Router();

// Accepts an Apollo username or email in `username` (or `email` for backward compatibility)
const loginValidation = [
  body().custom((value) => {
    if (!String(value?.username || value?.email || '').trim()) {
      throw new Error('Username or email is required');
    }
    return true;
  }),
  body('password').isString().notEmpty().withMessage('Password is required')
];

router.post('/login', loginValidation, login);
router.post('/refresh', refresh);
router.post('/logout', logout);
router.get('/me', protect, getMe);
router.put('/updatedetails', protect, updateDetails);

module.exports = router;
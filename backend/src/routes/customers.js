const express = require('express');
const { body } = require('express-validator');
const {
  getCustomers,
  getCustomer,
  createCustomer,
  updateCustomer,
  deleteCustomer
} = require('../controllers/customers');

const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// Temporarily disable authentication for testing
// router.use(protect);

// Validation rules
const customerValidation = [
  body('firstName').trim().isLength({ min: 1 }).withMessage('First name is required'),
  body('lastName').trim().isLength({ min: 1 }).withMessage('Last name is required'),
  body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
  body('birthdate')
    .isISO8601()
    .withMessage('Valid birthdate is required')
    .custom((value) => {
      const birthDate = new Date(value);
      const today = new Date();

      if (birthDate >= today) {
        throw new Error('Birthdate cannot be in the future');
      }

      const eighteenYearsAgo = new Date(today);
      eighteenYearsAgo.setFullYear(today.getFullYear() - 18);
      if (birthDate > eighteenYearsAgo) {
        throw new Error('Customer must be at least 18 years old');
      }

      const maxAgeDate = new Date(today);
      maxAgeDate.setFullYear(today.getFullYear() - 120);
      if (birthDate < maxAgeDate) {
        throw new Error('Please enter a valid birthdate');
      }

      return true;
    }),
  body('outlet').trim().isLength({ min: 1 }).withMessage('Outlet is required')
];

router
  .route('/')
  .get(getCustomers)
  .post(customerValidation, createCustomer);

router
  .route('/:id')
  .get(getCustomer)
  .put(customerValidation, updateCustomer)
  .delete(deleteCustomer);

module.exports = router;
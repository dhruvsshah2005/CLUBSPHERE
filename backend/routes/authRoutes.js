// backend/routes/authRoutes.js
const express = require('express');
const authController = require('../controllers/authController');
const validate = require('../middleware/validateMiddleware');
const { signupSchema, loginSchema } = require('../middleware/authValidation');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// The request flows through validation first, then proceeds to the controller if safe
router.post('/signup', validate(signupSchema), authController.signup);
router.post('/login', validate(loginSchema), authController.login);
router.get('/logout', authController.logout);
router.get('/me', protect, authController.getMe);

module.exports = router;
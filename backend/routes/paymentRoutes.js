// backend/routes/paymentRoutes.js
const express = require('express');
const paymentController = require('../controllers/paymentController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/checkout', protect, restrictTo('student', 'club_leader'), paymentController.reserveAndOrder);
router.post('/verify', protect, restrictTo('student', 'club_leader'), paymentController.verifyPayment);

// CRITICAL INTERVIEW DETAIL: Webhook receivers MUST be public endpoints. Verification is driven by cryptohash signatures.
router.post('/webhook', express.json(), paymentController.razorpayWebhook);

module.exports = router;
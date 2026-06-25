// backend/routes/aiRoutes.js
const express = require('express');
const aiController = require('../controllers/aiController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

// Protected gateway: Only authorized club leaders can consume AI processing allocations
router.post('/generate-event', protect, restrictTo('club_leader'), aiController.generateEventDetails);

module.exports = router;
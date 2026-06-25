// backend/routes/eventRoutes.js
const express = require('express');
const eventController = require('../controllers/eventController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

// Public / Student Endpoint Channels
router.get('/live', eventController.getLiveEvents);

// History Tracking Pipeline Endpoint (Requires authentication)
router.get('/my-proposals', protect, restrictTo('club_leader'), eventController.getMyProposals);

// Operational Event Proposal Endpoint Flow 
router.post('/propose', protect, restrictTo('club_leader'), eventController.proposeEvent);

router.post('/register/:eventId', protect, restrictTo('student', 'club_leader'), eventController.registerForEvent);

// Faculty Authorization Review Endpoint Gate
router.patch('/review/:eventId', protect, restrictTo('faculty'), eventController.reviewEventWorkflow);

// Wallet Metrics (Requires club leader credentials)
router.get('/my-club-wallet', protect, restrictTo('club_leader'), eventController.getMyClubMetrics);

// Claim Certificate (Requires student/leader credentials)
router.get('/:eventId/claim-certificate', protect, restrictTo('student', 'club_leader'), eventController.claimCertificate);

// Mark Attendance (Requires student/leader credentials)
router.post('/:eventId/attend', protect, restrictTo('student', 'club_leader'), eventController.markAttendance);

module.exports = router;
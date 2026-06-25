// backend/routes/recruitmentRoutes.js
const express = require('express');
const recruitmentController = require('../controllers/recruitmentController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

// Authenticated Student Gateways
router.post('/apply', protect, restrictTo('student', 'club_leader'), recruitmentController.applyToClub);
router.get('/my-applications', protect, restrictTo('student', 'club_leader'), recruitmentController.getStudentApplications);

// Authenticated Club Leader Management Dashboards
router.get('/applicants', protect, restrictTo('club_leader'), recruitmentController.getClubApplicants);
router.patch('/review/:applicationId', protect, restrictTo('club_leader'), recruitmentController.updateApplicantStatus);

module.exports = router;
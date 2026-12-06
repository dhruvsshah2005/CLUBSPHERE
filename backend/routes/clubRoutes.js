// backend/routes/clubRoutes.js
const express = require('express');
const clubController = require('../controllers/clubController');
const { protect, restrictTo } = require('../middleware/authMiddleware');

const router = express.Router();

// Publicly viewable — all clubs
router.get('/', clubController.getAllClubs);

// Student: only clubs currently running recruitment drives
router.get('/open-drives', clubController.getOpenDrives);

// Club Leader: get their own club profile (must be before /:id if ever added)
router.get('/my-club', protect, restrictTo('club_leader'), clubController.getMyClub);

// Administrative access controls
router.post('/', protect, restrictTo('faculty'), clubController.createClub);
router.patch('/:clubId/leader', protect, restrictTo('faculty'), clubController.reassignClubLeader);

// Club Leader recruitment configurations
router.patch('/recruitment', protect, restrictTo('club_leader'), clubController.updateRecruitmentSettings);

module.exports = router;
// backend/controllers/clubController.js
const Club = require('../models/Club');
const User = require('../models/User');
const { AppError, catchAsync } = require('../middleware/errorHandler');

// 1. Faculty-Only: Provision/Create a New Club on Campus
exports.createClub = catchAsync(async (req, res, next) => {
  const { name, description, category, leaderEmail } = req.body;

  // Find the user designated to be the leader
  const leaderUser = await User.findOne({ email: leaderEmail });
  if (!leaderUser) {
    return next(new AppError('No user found with that email address to assign as Leader.', 404));
  }

  // Update their role to club_leader automatically
  leaderUser.role = 'club_leader';
  await leaderUser.save({ validateBeforeSave: false });

  const newClub = await Club.create({
    name,
    description,
    category,
    leader: leaderUser._id,
    budget: { allocated: 50000, spent: 0 } // Initialize with a standard starting budget
  });

  res.status(201).json({
    status: 'success',
    data: { club: newClub }
  });
});

// 2. Public/Student: Fetch All Active Clubs
exports.getAllClubs = catchAsync(async (req, res, next) => {
  const clubs = await Club.find().populate('leader', 'name email');
  res.status(200).json({
    status: 'success',
    results: clubs.length,
    data: { clubs }
  });
});

// 2b. Public/Student: Fetch Only Clubs With Active Recruitment Drives
exports.getOpenDrives = catchAsync(async (req, res, next) => {
  const clubs = await Club.find({ recruitmentActive: true }).populate('leader', 'name email');
  res.status(200).json({
    status: 'success',
    results: clubs.length,
    data: { clubs }
  });
});

// 2c. Club Leader: Get Their Own Club Profile
exports.getMyClub = catchAsync(async (req, res, next) => {
  const club = await Club.findOne({ leader: req.user._id }).populate('leader', 'name email');
  if (!club) {
    return next(new AppError('You do not manage an active club profile.', 404));
  }
  res.status(200).json({
    status: 'success',
    data: { club }
  });
});

// 3. Club Leader: Update Recruitment Status and Settings
exports.updateRecruitmentSettings = catchAsync(async (req, res, next) => {
  const { recruitmentActive, recruitmentFormFields } = req.body;

  const club = await Club.findOne({ leader: req.user._id });
  if (!club) {
    return next(new AppError('You do not manage an active club profile.', 404));
  }

  if (recruitmentActive !== undefined) {
    club.recruitmentActive = recruitmentActive;
  }
  if (recruitmentFormFields) {
    club.recruitmentFormFields = recruitmentFormFields;
  }

  await club.save();

  res.status(200).json({
    status: 'success',
    message: 'Club recruitment settings successfully updated.',
    data: { club }
  });
});
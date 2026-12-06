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
    leaderEmail: leaderUser.email.toLowerCase(),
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

// 4. Faculty-Only: Reassign a Club's Leader by Email
exports.reassignClubLeader = catchAsync(async (req, res, next) => {
  const { clubId } = req.params;
  const { leaderEmail } = req.body;

  if (!leaderEmail || !leaderEmail.trim()) {
    return next(new AppError('Please provide the new leader email address.', 400));
  }

  const normalizedEmail = leaderEmail.trim().toLowerCase();
  const newLeader = await User.findOne({ email: normalizedEmail });
  if (!newLeader) {
    return next(new AppError('No user found with that email address to assign as Leader.', 404));
  }

  const club = await Club.findById(clubId);
  if (!club) {
    return next(new AppError('Target club profile not located.', 404));
  }

  const previousLeaderId = club.leader;

  // Promote new leader and link club
  if (newLeader.role === 'student') {
    newLeader.role = 'club_leader';
    await newLeader.save({ validateBeforeSave: false });
  }

  club.leader = newLeader._id;
  club.leaderEmail = newLeader.email.toLowerCase();
  await club.save();

  // If the previous leader exists and no longer leads any other club, revert role to student
  if (previousLeaderId && previousLeaderId.toString() !== newLeader._id.toString()) {
    const stillLeadsAnother = await Club.exists({ leader: previousLeaderId });
    if (!stillLeadsAnother) {
      await User.findByIdAndUpdate(previousLeaderId, { role: 'student' });
    }
  }

  const populatedClub = await Club.findById(club._id).populate('leader', 'name email');

  res.status(200).json({
    status: 'success',
    message: `Leader reassigned to ${newLeader.email}.`,
    data: { club: populatedClub }
  });
});
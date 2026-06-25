// backend/controllers/recruitmentController.js
const Application = require('../models/Application');
const Club = require('../models/Club');
const User = require('../models/User');
const { AppError, catchAsync } = require('../middleware/errorHandler');

// 1. Student-Only: Submit an Application to an Open Recruitment Drive
exports.applyToClub = catchAsync(async (req, res, next) => {
  const { clubId, answers } = req.body;

  const club = await Club.findById(clubId);
  if (!club) {
    return next(new AppError('Target club profile not located.', 404));
  }

  if (!club.recruitmentActive) {
    return next(new AppError('Recruitment drives for this club are currently closed.', 400));
  }

  // Check if the student has already submitted an application to this club to prevent double submissions
  const existingApp = await Application.findOne({ student: req.user._id, club: clubId });
  if (existingApp) {
    return next(new AppError('You have already submitted an active application to this club.', 400));
  }

  const newApplication = await Application.create({
    student: req.user._id,
    club: clubId,
    answers
  });

  // Emit real-time Socket.IO event
  const io = req.app.get('io');
  if (io) {
    io.emit('application_submitted', { clubId, application: newApplication });
  }

  res.status(201).json({
    status: 'success',
    data: { application: newApplication }
  });
});

// 2. Club Leader-Only: Fetch All Submissions for their Specific Club
exports.getClubApplicants = catchAsync(async (req, res, next) => {
  const club = await Club.findOne({ leader: req.user._id });
  if (!club) {
    return next(new AppError('You do not manage an active club profile.', 404));
  }

  // Uses our compound index { club: 1, status: 1 } for fast filtering performance
  const applications = await Application.find({ club: club._id })
    .populate('student', 'name email skills interests')
    .sort('-createdAt');

  res.status(200).json({
    status: 'success',
    results: applications.length,
    data: { applications }
  });
});

// 3. Club Leader-Only: Advance Candidate Status through the Screening Pipeline
exports.updateApplicantStatus = catchAsync(async (req, res, next) => {
  const { applicationId } = req.params;
  const { status, interviewDetails } = req.body; // status expect: SHORTLISTED, ACCEPTED, etc.

  const application = await Application.findById(applicationId).populate('club');
  if (!application) {
    return next(new AppError('Target recruitment application record not found.', 404));
  }

  // Verify that the logged-in Club Leader actually owns this application's target club
  if (application.club.leader.toString() !== req.user._id.toString()) {
    return next(new AppError('Unauthorized access matrix validation failure.', 403));
  }

  application.status = status;
  if (interviewDetails) {
    application.interviewDetails = interviewDetails;
  }

  await application.save();

  // SYSTEM INTERLOCK MECHANIC: If accepted, automatically link the student to the club's roster
  if (status === 'ACCEPTED') {
    await User.findByIdAndUpdate(application.student, {
      $addToSet: { joinedClubs: { clubId: application.club._id } } // $addToSet prevents duplicate array data mutations
    });
  }

  // Emit real-time Socket.IO event
  const io = req.app.get('io');
  if (io) {
    io.emit('application_status_updated', { 
      studentId: application.student.toString(), 
      applicationId: applicationId.toString(), 
      status 
    });
  }

  res.status(200).json({
    status: 'success',
    message: `Application advanced successfully to state: ${status}`,
    data: { application }
  });
});

// 4. Student-Only: Fetch Submitted Applications
exports.getStudentApplications = catchAsync(async (req, res, next) => {
  const applications = await Application.find({ student: req.user._id }).populate('club', 'name category recruitmentActive description');
  
  res.status(200).json({
    status: 'success',
    results: applications.length,
    data: { applications }
  });
});
// backend/controllers/authController.js
const User = require('../models/User');
const Club = require('../models/Club');
const jwt = require('jsonwebtoken');
const { AppError, catchAsync } = require('../middleware/errorHandler');
const { env } = require('../config/db');

// Helper function to generate tokens and append them directly to secure HttpOnly cookies
const signAndSendToken = (user, statusCode, res) => {
  const token = jwt.sign({ id: user._id, role: user.role }, env.JWT_SECRET, {
    expiresIn: '1d' // Token expires in 24 hours
  });

  const cookieOptions = {
    expires: new Date(Date.now() + 24 * 60 * 60 * 1000), // 1 day calculation
    httpOnly: true, // Crucial: Inaccessible to client-side JavaScript scripts (Kills XSS vulnerabilities)
    secure: env.NODE_ENV === 'production', // Transmits only over HTTPS in production
    sameSite: 'lax' // Mitigates Cross-Site Request Forgery (CSRF) vectors
  };

  // Strip password hash out of the client response payload
  user.password = undefined;

  res.cookie('jwt', token, cookieOptions);

  res.status(statusCode).json({
    status: 'success',
    token,
    data: { user }
  });
};

// 1. Student / User Registration Flow
exports.signup = catchAsync(async (req, res, next) => {
  const { name, email, password, role, interests, skills } = req.body;

  // Dynamically assigns the role passed from the dropdown (defaults to 'student')
  const assignedRole = role || 'student';

  const newUser = await User.create({
    name,
    email,
    password,
    role: assignedRole,
    interests: interests || [],
    skills: skills || []
  });

  // Auto-relink any club whose leaderEmail matches this newly registered user,
  // provided the previous leader user record was deleted (orphaned club).
  const matchingClubs = await Club.find({ leaderEmail: newUser.email.toLowerCase() });
  let relinked = false;
  for (const club of matchingClubs) {
    const previousLeaderExists = await User.exists({ _id: club.leader });
    if (!previousLeaderExists) {
      club.leader = newUser._id;
      await club.save();
      relinked = true;
    }
  }
  if (relinked && newUser.role === 'student') {
    newUser.role = 'club_leader';
    await newUser.save({ validateBeforeSave: false });
  }

  signAndSendToken(newUser, 201, res);
});

// 2. Main Login Verification Flow
exports.login = catchAsync(async (req, res, next) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return next(new AppError('Please provide email and password.', 400));
  }

  // Explicitly fetch the password hash which was hidden by default configuration inside our schema
  const user = await User.findOne({ email }).select('+password');

  if (!user || !(await user.correctPassword(password, user.password))) {
    return next(new AppError('Incorrect email or password.', 401));
  }

  signAndSendToken(user, 200, res);
});

// 3. User Session Termination (Logout)
exports.logout = (req, res) => {
  res.cookie('jwt', 'loggedout', {
    expires: new Date(Date.now() + 10 * 1000), // Set token to expire in 10 seconds
    httpOnly: true
  });
  res.status(200).json({ status: 'success', message: 'User session destroyed successfully.' });
};


// 4. Return active user profile on refresh (req.user is populated by protect middleware)
exports.getMe = catchAsync(async (req, res, next) => {
  res.status(200).json({
    status: 'success',
    data: {
      user: req.user
    }
  });
});
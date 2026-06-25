// backend/middleware/authMiddleware.js
const jwt = require('jsonwebtoken');
const { promisify } = require('util');
const User = require('../models/User');
const { AppError, catchAsync } = require('./errorHandler');
const { env } = require('../config/db');

// The structural route lock middleware layer
exports.protect = catchAsync(async (req, res, next) => {
  let token;

  // 1. Extract the token signature from incoming headers or secure cookies
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies.jwt) {
    token = req.cookies.jwt;
  }

  if (!token) {
    return next(new AppError('You are not logged in! Please log in to get access.', 401));
  }

  // 2. Cryptographic token validation execution step
  const decoded = await promisify(jwt.verify)(token, env.JWT_SECRET);

  // 3. Ensure the underlying user record still exists inside the database
  const currentUser = await User.findById(decoded.id);
  if (!currentUser) {
    return next(new AppError('The user belonging to this token no longer exists.', 401));
  }

  // Grant Access: Pass the authorized user object into the execution pipeline context
  req.user = currentUser;
  next();
});

// The strict Role-Based Access Control gatekeeper mapping function
exports.restrictTo = (...allowedRoles) => {
  return (req, res, next) => {
    // req.user was appended by our 'protect' middleware preceding this step
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to perform this action.', 403));
    }
    next();
  };
};
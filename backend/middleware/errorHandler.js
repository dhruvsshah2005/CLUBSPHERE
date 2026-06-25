// backend/middleware/errorHandler.js

/**
 * Custom operational error class to flag known client-side issues
 * (e.g., validation failures, invalid credentials, resource not found)
 */
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    // 4xx errors denote a client failure, 5xx denotes internal server faults
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    
    // Crucial: Determines if the error is safe to reveal to the client in production
    this.isOperational = true;

    // Captures the call stack trace so we can locate exactly where the error originated
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Asynchronous high-order function wrapper.
 * Eliminates the requirement to write try/catch blocks inside Express controllers.
 */
const catchAsync = (fn) => {
  return (req, res, next) => {
    fn(req, res, next).catch(next); // Caught errors are automatically forwarded to Express's global handler via next()
  };
};

/**
 * Global centralized Express error processing middleware
 */
const globalErrorHandler = (err, req, res, next) => {
  err.statusCode = err.statusCode || 500;
  err.status = err.status || 'error';

  if (process.env.NODE_ENV === 'development') {
    // Development Environment: Expose strings directly without passing the native Error instance to avoid serialization crashes
    res.status(err.statusCode).json({
      status: err.status,
      message: err.message,
      stack: err.stack
    });
  } else {
    // Production Environment: Keep logs highly secure
    if (err.isOperational) {
      // Known operational client failure (Safe to display custom explanation message)
      res.status(err.statusCode).json({
        status: err.status,
        message: err.message
      });
    } else {
      // Unknown internal bug (Database crash, memory leak, syntax crash)
      console.error('🔥 CRITICAL UNEXPECTED EXCEPTION:', err);
      
      res.status(500).json({
        status: 'error',
        message: 'Internal server initialization anomaly. Remediation required.'
      });
    }
  }
};

module.exports = { AppError, catchAsync, globalErrorHandler };
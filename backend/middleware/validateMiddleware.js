// backend/middleware/validateMiddleware.js
const { AppError } = require('./errorHandler');

/**
 * Robust middleware to validate incoming request data against any Zod schema structure
 */
const validate = (schema) => (req, res, next) => {
  // Check if the schema expects a nested body property or if it's flat
  const targetToParse = schema.shape && schema.shape.body ? { body: req.body, query: req.query, params: req.params } : req.body;
  
  const result = schema.safeParse(targetToParse);

  if (!result.success) {
    const errorMessages = result.error.errors.map(err => `${err.path.join('.')} : ${err.message}`);
    return next(new AppError(`Validation Failed: ${errorMessages.join(', ')}`, 400));
  }

  // Assign the data structures back safely based on how it was parsed
  if (schema.shape && schema.shape.body) {
    req.body = result.data.body;
  } else {
    req.body = result.data;
  }
  
  next();
};

module.exports = validate;
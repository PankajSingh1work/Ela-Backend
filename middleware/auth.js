const { getUserFromToken } = require('../utils/supabase');

/**
 * Middleware to validate JWT token and authenticate user
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next function
 */
async function authenticateToken(req, res, next) {
  try {
    // Get token from cookies
    const token = req.cookies.access_token;

    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'Access token required',
        code: 'MISSING_TOKEN'
      });
    }

    // Validate token with Supabase
    const result = await getUserFromToken(token);

    if (!result.success) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired token',
        code: 'INVALID_TOKEN'
      });
    }

    // Add user data to request object
    req.user = result.data.user;
    next();
  } catch (error) {
    console.error('Authentication middleware error:', error);
    return res.status(500).json({
      success: false,
      error: 'Authentication failed',
      code: 'AUTH_ERROR'
    });
  }
}

/**
 * Middleware to validate input data for authentication endpoints
 * @param {Array} requiredFields - Array of required field names
 * @returns {Function} Express middleware function
 */
function validateAuthInput(requiredFields) {
  return (req, res, next) => {
    const errors = {};

    // Check for required fields
    requiredFields.forEach(field => {
      if (!req.body[field]) {
        errors[field] = `${field} is required`;
      }
    });

    // Validate email format if email is provided
    if (req.body.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(req.body.email)) {
      errors.email = 'Invalid email format';
    }

    // Validate password length if password is provided
    if (req.body.password && req.body.password.length < 6) {
      errors.password = 'Password must be at least 6 characters long';
    }

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: errors
      });
    }

    next();
  };
}

module.exports = {
  authenticateToken,
  validateAuthInput
};
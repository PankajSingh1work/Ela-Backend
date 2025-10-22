const validator = require('validator');

// Input validation and sanitization utilities
class ValidationError extends Error {
  constructor(message, field = null) {
    super(message);
    this.name = 'ValidationError';
    this.field = field;
  }
}

// Email validation
const validateEmail = (email) => {
  if (!email) {
    throw new ValidationError('Email is required', 'email');
  }
  
  if (typeof email !== 'string') {
    throw new ValidationError('Email must be a string', 'email');
  }
  
  const sanitizedEmail = validator.escape(email.trim().toLowerCase());
  
  if (!validator.isEmail(sanitizedEmail)) {
    throw new ValidationError('Please provide a valid email address', 'email');
  }
  
  if (sanitizedEmail.length > 254) {
    throw new ValidationError('Email address is too long', 'email');
  }
  
  return sanitizedEmail;
};

// Password validation
const validatePassword = (password) => {
  if (!password) {
    throw new ValidationError('Password is required', 'password');
  }
  
  if (typeof password !== 'string') {
    throw new ValidationError('Password must be a string', 'password');
  }
  
  if (password.length < 6) {
    throw new ValidationError('Password must be at least 6 characters long', 'password');
  }
  
  if (password.length > 128) {
    throw new ValidationError('Password is too long (max 128 characters)', 'password');
  }
  
  // Minimal validation for development - only check length
  // No pattern restrictions for development ease
  
  return password; // Don't sanitize passwords as they may contain special characters
};

// Message content validation
const validateMessage = (message) => {
  if (!message) {
    throw new ValidationError('Message is required', 'message');
  }
  
  if (typeof message !== 'string') {
    throw new ValidationError('Message must be a string', 'message');
  }
  
  const trimmedMessage = message.trim();
  
  if (trimmedMessage.length === 0) {
    throw new ValidationError('Message cannot be empty', 'message');
  }
  
  if (trimmedMessage.length > 4000) {
    throw new ValidationError('Message is too long (max 4000 characters)', 'message');
  }
  
  // Basic sanitization - remove potentially harmful content without HTML encoding
  let sanitizedMessage = trimmedMessage
    .replace(/\x00/g, '') // Remove null bytes
    .replace(/\r\n/g, '\n') // Normalize line endings
    .replace(/\r/g, '\n'); // Normalize line endings
  
  // Remove excessive whitespace but preserve single line breaks
  sanitizedMessage = sanitizedMessage.replace(/[ \t]+/g, ' ');
  
  return sanitizedMessage;
};

// Session ID validation
const validateSessionId = (sessionId) => {
  if (!sessionId || sessionId === null || sessionId === undefined) {
    return null; // Optional field
  }
  
  if (typeof sessionId !== 'string') {
    throw new ValidationError('Session ID must be a string', 'sessionId');
  }
  
  // Basic UUID format validation (allow both UUID and custom formats)
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const customIdRegex = /^chat-\d+-[a-z0-9]+$/i;
  
  if (!uuidRegex.test(sessionId) && !customIdRegex.test(sessionId)) {
    throw new ValidationError('Invalid session ID format', 'sessionId');
  }
  
  return sessionId;
};

// Title validation
const validateTitle = (title) => {
  if (!title) {
    throw new ValidationError('Title is required', 'title');
  }
  
  if (typeof title !== 'string') {
    throw new ValidationError('Title must be a string', 'title');
  }
  
  const trimmedTitle = title.trim();
  
  if (trimmedTitle.length === 0) {
    throw new ValidationError('Title cannot be empty', 'title');
  }
  
  if (trimmedTitle.length > 200) {
    throw new ValidationError('Title is too long (max 200 characters)', 'title');
  }
  
  return validator.escape(trimmedTitle);
};

// General string sanitization
const sanitizeString = (str, maxLength = 1000) => {
  if (!str) return '';
  
  if (typeof str !== 'string') {
    throw new ValidationError('Input must be a string');
  }
  
  let sanitized = validator.escape(str.trim());
  
  if (sanitized.length > maxLength) {
    throw new ValidationError(`Input is too long (max ${maxLength} characters)`);
  }
  
  return sanitized;
};

// Validate and sanitize request body
const validateRequestBody = (body, requiredFields = [], allowedFields = null) => {
  if (!body || typeof body !== 'object') {
    throw new ValidationError('Request body must be a valid JSON object');
  }
  
  // Check for required fields
  for (const field of requiredFields) {
    if (!(field in body)) {
      throw new ValidationError(`Missing required field: ${field}`, field);
    }
  }
  
  // Check for unexpected fields (basic protection against injection)
  // Use provided allowedFields or default list
  const defaultAllowedFields = ['email', 'password', 'message', 'confirmPassword', 'sessionId', 'title'];
  const fieldsToCheck = allowedFields || defaultAllowedFields;
  const bodyFields = Object.keys(body);
  const unexpectedFields = bodyFields.filter(field => !fieldsToCheck.includes(field));
  
  if (unexpectedFields.length > 0) {
    throw new ValidationError(`Unexpected fields: ${unexpectedFields.join(', ')}`);
  }
  
  return body;
};

// Rate limiting validation
const validateRateLimit = (req) => {
  // Check if rate limit headers are present (set by express-rate-limit)
  if (req.rateLimit && req.rateLimit.remaining <= 0) {
    const error = new Error('Too many requests. Please try again later.');
    error.name = 'RateLimitError';
    error.status = 429;
    throw error;
  }
};

// Middleware for input validation
const validationMiddleware = (validationRules) => {
  return (req, res, next) => {
    try {
      // Validate rate limiting
      validateRateLimit(req);
      
      // Validate request body structure
      validateRequestBody(req.body, validationRules.required || [], validationRules.allowedFields);
      
      // Apply specific validation rules
      if (validationRules.email && req.body.email) {
        req.body.email = validateEmail(req.body.email);
      }
      
      if (validationRules.password && req.body.password) {
        req.body.password = validatePassword(req.body.password);
      }
      
      if (validationRules.message && req.body.message) {
        req.body.message = validateMessage(req.body.message);
      }
      
      if (validationRules.sessionId) {
        req.body.sessionId = validateSessionId(req.body.sessionId);
      }
      
      if (validationRules.title && req.body.title) {
        req.body.title = validateTitle(req.body.title);
      }
      
      // Sanitize other string fields
      for (const [key, value] of Object.entries(req.body)) {
        if (typeof value === 'string' && !['password', 'sessionId'].includes(key)) {
          req.body[key] = sanitizeString(value);
        }
      }
      
      next();
    } catch (error) {
      next(error);
    }
  };
};

module.exports = {
  ValidationError,
  validateEmail,
  validatePassword,
  validateMessage,
  validateSessionId,
  validateTitle,
  sanitizeString,
  validateRequestBody,
  validateRateLimit,
  validationMiddleware
};
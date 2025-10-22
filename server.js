const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const SecurityUtils = require('./utils/security');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;
const isProduction = process.env.NODE_ENV === 'production';

// Security middleware - helmet for security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "https://*.supabase.co", "https://api-inference.huggingface.co"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'none'"],
    },
  },
  crossOriginEmbedderPolicy: false, // Disable for API server
  hsts: {
    maxAge: 31536000, // 1 year
    includeSubDomains: true,
    preload: true
  }
}));

// Compression middleware for better performance
app.use(compression({
  filter: (req, res) => {
    if (req.headers['x-no-compression']) {
      return false;
    }
    return compression.filter(req, res);
  },
  level: 6,
  threshold: 1024
}));

// Logging middleware
if (isProduction) {
  app.use(morgan('combined'));
} else {
  app.use(morgan('dev'));
}

// Enhanced rate limiting with different limits for different endpoints
const createRateLimit = (windowMs, max, message) => rateLimit({
  windowMs,
  max,
  message: {
    success: false,
    error: message,
    code: 'RATE_LIMIT_EXCEEDED'
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      error: message,
      code: 'RATE_LIMIT_EXCEEDED',
      retryAfter: Math.round(windowMs / 1000)
    });
  }
});

// General rate limiting
const generalLimiter = createRateLimit(
  15 * 60 * 1000, // 15 minutes
  isProduction ? 100 : 1000, // Stricter in production
  'Too many requests from this IP, please try again later.'
);

// Stricter rate limiting for auth endpoints
const authLimiter = createRateLimit(
  15 * 60 * 1000, // 15 minutes
  isProduction ? 5 : 50, // Very strict for auth
  'Too many authentication attempts, please try again later.'
);

// Chat endpoint rate limiting
const chatLimiter = createRateLimit(
  1 * 60 * 1000, // 1 minute
  isProduction ? 20 : 100, // Reasonable for chat
  'Too many chat messages, please slow down.'
);

// Apply general rate limiting
app.use(generalLimiter);

// Enhanced CORS configuration for Render deployment
const corsOptions = {
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, Postman, etc.)
    if (!origin) return callback(null, true);
    
    const allowedOrigins = [
      // Development origins
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://localhost:3001',
      
      // Production origins (add your deployed frontend URLs)
      process.env.FRONTEND_URL,
      process.env.WEB_FRONTEND_URL,
      
      // Common deployment platforms
      /\.vercel\.app$/,
      /\.netlify\.app$/,
      /\.onrender\.com$/,
      
      // Expo development
      /^exp:\/\/.*$/,
      /^https?:\/\/.*\.exp\.direct$/,
    ];
    
    // In production, check against allowed origins
    if (isProduction) {
      const productionOrigins = process.env.ALLOWED_ORIGINS 
        ? process.env.ALLOWED_ORIGINS.split(',')
        : [];
      
      const allAllowed = [...allowedOrigins, ...productionOrigins].filter(Boolean);
      
      const isAllowed = allAllowed.some(allowed => {
        if (typeof allowed === 'string') {
          return allowed === origin;
        } else if (allowed instanceof RegExp) {
          return allowed.test(origin);
        }
        return false;
      });
      
      if (isAllowed) {
        callback(null, true);
      } else {
        console.log('CORS blocked origin:', origin);
        callback(null, true); // Allow all in production for now - can restrict later
      }
    } else {
      // In development, be more permissive
      callback(null, true);
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  exposedHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining'],
  maxAge: 86400 // 24 hours
};

app.use(cors(corsOptions));

// Body parsing middleware with size limits
app.use(express.json({ 
  limit: '10mb',
  verify: (req, res, buf) => {
    // Store raw body for webhook verification if needed
    req.rawBody = buf;
  }
}));

app.use(express.urlencoded({ 
  extended: true, 
  limit: '10mb' 
}));

app.use(cookieParser());

// Trust proxy in production (for proper IP detection behind load balancers)
if (isProduction) {
  app.set('trust proxy', 1);
}

// Additional security middleware
app.use(SecurityUtils.securityHeadersMiddleware());
app.use(SecurityUtils.securityLogger);

// Routes
const authRoutes = require('./routes/auth');
const chatRoutes = require('./routes/chat');

// Health check route with more detailed information
app.get('/api/health', (req, res) => {
  const healthCheck = {
    status: 'OK',
    message: 'Server is running',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development',
    version: process.env.npm_package_version || '1.0.0'
  };

  // Don't expose sensitive information in production
  if (!isProduction) {
    healthCheck.memory = process.memoryUsage();
    healthCheck.pid = process.pid;
  }

  res.json(healthCheck);
});

// API info route
app.get('/api', (req, res) => {
  res.json({
    name: 'AI Chatbot API',
    version: process.env.npm_package_version || '1.0.0',
    description: 'Backend API for AI Chatbot application',
    endpoints: {
      health: '/api/health',
      auth: '/api/auth/*',
      chat: '/api/chat/*'
    }
  });
});

// Authentication routes with specific rate limiting
app.use('/api/auth', authLimiter, authRoutes);

// Chat routes with specific rate limiting
app.use('/api/chat', chatLimiter, chatRoutes);

// Enhanced error handling middleware
app.use((err, req, res, next) => {
  // Log error details for debugging
  console.error('Error occurred:', {
    message: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
    timestamp: new Date().toISOString(),
    userAgent: req.get('User-Agent'),
    ip: req.ip
  });

  // Determine error status and message
  let status = err.status || err.statusCode || 500;
  let message = 'Something went wrong!';
  let code = 'INTERNAL_SERVER_ERROR';

  // Handle specific error types
  if (err.name === 'ValidationError') {
    status = 400;
    message = 'Invalid input data';
    code = 'VALIDATION_ERROR';
  } else if (err.name === 'UnauthorizedError' || err.name === 'JsonWebTokenError') {
    status = 401;
    message = 'Authentication required';
    code = 'UNAUTHORIZED';
  } else if (err.name === 'ForbiddenError') {
    status = 403;
    message = 'Access denied';
    code = 'FORBIDDEN';
  } else if (err.name === 'NotFoundError') {
    status = 404;
    message = 'Resource not found';
    code = 'NOT_FOUND';
  } else if (err.name === 'ConflictError') {
    status = 409;
    message = 'Resource conflict';
    code = 'CONFLICT';
  } else if (err.name === 'RateLimitError') {
    status = 429;
    message = 'Too many requests. Please try again later.';
    code = 'RATE_LIMIT_EXCEEDED';
  } else if (status >= 400 && status < 500) {
    // Client errors - use original message if available
    message = err.message || 'Bad request';
    code = 'CLIENT_ERROR';
  } else if (status >= 500) {
    // Server errors - don't expose internal details in production
    message = process.env.NODE_ENV === 'production' 
      ? 'Internal server error' 
      : err.message || 'Something went wrong!';
    code = 'SERVER_ERROR';
  }

  // Send error response
  res.status(status).json({
    success: false,
    error: message,
    code: code,
    ...(process.env.NODE_ENV === 'development' && {
      details: {
        stack: err.stack,
        originalMessage: err.message
      }
    })
  });
});

app.get('/', (req, res) => {
  res.send('Ela Backend API is running successfully 🚀');
});


// Enhanced 404 handler
app.use('*', (req, res) => {
  console.log('404 - Route not found:', {
    url: req.originalUrl,
    method: req.method,
    timestamp: new Date().toISOString(),
    ip: req.ip
  });

  res.status(404).json({
    success: false,
    error: `Route ${req.method} ${req.originalUrl} not found`,
    code: 'NOT_FOUND',
    suggestion: 'Please check the URL and try again'
  });
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

module.exports = app;


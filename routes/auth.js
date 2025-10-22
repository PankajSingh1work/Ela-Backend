const express = require('express');
const { 
  signUpUser, 
  signInUser, 
  signOutUser, 
  refreshAccessToken,
  handleSupabaseError 
} = require('../utils/supabase');
const { validateAuthInput, authenticateToken } = require('../middleware/auth');
const { validationMiddleware } = require('../utils/validation');

const router = express.Router();

/**
 * POST /api/auth/register
 * Register a new user with email and password
 */
router.post('/register', 
  validationMiddleware({ 
    required: ['email', 'password'], 
    email: true, 
    password: true 
  }), 
  validateAuthInput(['email', 'password']), 
  async (req, res) => {
  try {
    const { email, password } = req.body;

    // Register user with Supabase
    const result = await signUpUser(email, password);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: result.error,
        code: 'REGISTRATION_FAILED'
      });
    }

    const { user, session } = result.data;

    if (!session) {
      return res.status(500).json({
        success: false,
        error: 'Registration successful but session creation failed',
        code: 'SESSION_CREATION_ERROR'
      });
    }

    // Set secure HTTP-only cookies for tokens
    res.cookie('access_token', session.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
      maxAge: 60 * 60 * 1000 // 1 hour
    });

    res.cookie('refresh_token', session.refresh_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    res.status(201).json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email
        },
        access_token: session.access_token,
        refresh_token: session.refresh_token
      }
    });

  } catch (error) {
    console.error('Registration error:', error);
    const errorResponse = handleSupabaseError(error);
    res.status(500).json(errorResponse);
  }
});

/**
 * POST /api/auth/login
 * Authenticate user with email and password
 */
router.post('/login', 
  validationMiddleware({ 
    required: ['email', 'password'], 
    email: true, 
    password: true 
  }), 
  validateAuthInput(['email', 'password']), 
  async (req, res) => {
  try {
    const { email, password } = req.body;

    // Authenticate user with Supabase
    const result = await signInUser(email, password);

    if (!result.success) {
      return res.status(401).json({
        success: false,
        error: result.error,
        code: 'LOGIN_FAILED'
      });
    }

    const { user, session } = result.data;

    if (!session) {
      return res.status(401).json({
        success: false,
        error: 'Authentication failed',
        code: 'SESSION_ERROR'
      });
    }

    // Set secure HTTP-only cookies for tokens
    res.cookie('access_token', session.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
      maxAge: 60 * 60 * 1000 // 1 hour
    });

    res.cookie('refresh_token', session.refresh_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email
        },
        access_token: session.access_token,
        refresh_token: session.refresh_token
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    const errorResponse = handleSupabaseError(error);
    res.status(500).json(errorResponse);
  }
});

/**
 * POST /api/auth/logout
 * Logout user and invalidate session
 */
router.post('/logout', authenticateToken, async (req, res) => {
  try {
    // Sign out user from Supabase
    const result = await signOutUser();

    if (!result.success) {
      return res.status(500).json({
        success: false,
        error: result.error,
        code: 'LOGOUT_FAILED'
      });
    }

    // Clear authentication cookies
    res.clearCookie('access_token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax'
    });

    res.clearCookie('refresh_token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax'
    });

    res.json({
      success: true,
      message: 'Logged out successfully'
    });

  } catch (error) {
    console.error('Logout error:', error);
    const errorResponse = handleSupabaseError(error);
    res.status(500).json(errorResponse);
  }
});

/**
 * GET /api/auth/debug
 * Debug endpoint to check cookies and tokens
 */
router.get('/debug', async (req, res) => {
  try {
    const accessToken = req.cookies.access_token;
    const refreshToken = req.cookies.refresh_token;
    
    res.json({
      success: true,
      debug: {
        hasAccessToken: !!accessToken,
        hasRefreshToken: !!refreshToken,
        accessTokenLength: accessToken ? accessToken.length : 0,
        refreshTokenLength: refreshToken ? refreshToken.length : 0,
        cookies: Object.keys(req.cookies),
        headers: {
          cookie: req.headers.cookie ? 'present' : 'missing',
          userAgent: req.headers['user-agent']
        }
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/auth/me
 * Get current authenticated user information
 */
router.get('/me', authenticateToken, async (req, res) => {
  try {
    // User information is already available from the authenticateToken middleware
    const user = req.user;

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email
        }
      }
    });

  } catch (error) {
    console.error('Get current user error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get user information',
      code: 'USER_INFO_ERROR'
    });
  }
});

/**
 * POST /api/auth/refresh
 * Refresh access token using refresh token
 */
router.post('/refresh', async (req, res) => {
  try {
    // Get refresh token from cookies
    const refreshToken = req.cookies.refresh_token;

    if (!refreshToken) {
      return res.status(401).json({
        success: false,
        error: 'Refresh token required',
        code: 'MISSING_REFRESH_TOKEN'
      });
    }

    // Refresh session with Supabase
    const result = await refreshAccessToken(refreshToken);

    if (!result.success) {
      // Clear invalid cookies
      res.clearCookie('access_token', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax'
      });

      res.clearCookie('refresh_token', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax'
      });

      return res.status(401).json({
        success: false,
        error: 'Invalid or expired refresh token',
        code: 'REFRESH_FAILED'
      });
    }

    const { user, session } = result.data;

    if (!session) {
      return res.status(401).json({
        success: false,
        error: 'Session refresh failed',
        code: 'SESSION_REFRESH_ERROR'
      });
    }

    // Set new secure HTTP-only cookies for tokens
    res.cookie('access_token', session.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
      maxAge: 60 * 60 * 1000 // 1 hour
    });

    res.cookie('refresh_token', session.refresh_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email
        },
        access_token: session.access_token,
        refresh_token: session.refresh_token
      }
    });

  } catch (error) {
    console.error('Token refresh error:', error);
    const errorResponse = handleSupabaseError(error);
    res.status(500).json(errorResponse);
  }
});

module.exports = router;
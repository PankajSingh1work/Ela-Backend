const { createClient } = require('@supabase/supabase-js');

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables. Please check SUPABASE_URL and SUPABASE_ANON_KEY.');
}

// Client for auth operations (uses anon key)
const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Admin client for server-side operations (bypasses RLS)
const supabaseAdmin = supabaseServiceKey 
  ? createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    })
  : supabase; // Fallback to regular client if no service key

/**
 * Helper function to handle Supabase authentication
 * @param {string} email - User email
 * @param {string} password - User password
 * @returns {Object} Authentication result
 */
async function signUpUser(email, password) {
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
    });

    if (error) {
      throw new Error(error.message);
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Helper function to sign in user
 * @param {string} email - User email
 * @param {string} password - User password
 * @returns {Object} Authentication result
 */
async function signInUser(email, password) {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      throw new Error(error.message);
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Helper function to sign out user
 * @returns {Object} Sign out result
 */
async function signOutUser() {
  try {
    const { error } = await supabase.auth.signOut();

    if (error) {
      throw new Error(error.message);
    }

    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Helper function to get user from JWT token
 * @param {string} token - JWT access token
 * @returns {Object} User data
 */
async function getUserFromToken(token) {
  try {
    const { data, error } = await supabase.auth.getUser(token);

    if (error) {
      throw new Error(error.message);
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Helper function to refresh access token
 * @param {string} refreshToken - Refresh token
 * @returns {Object} Token refresh result
 */
async function refreshAccessToken(refreshToken) {
  try {
    const { data, error } = await supabase.auth.refreshSession({
      refresh_token: refreshToken,
    });

    if (error) {
      throw new Error(error.message);
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}/**
 * 
Helper function to save chat message to database
 * @param {string} userId - User ID
 * @param {string} role - Message role ('user' or 'assistant')
 * @param {string} content - Message content
 * @returns {Object} Database operation result
 */
async function saveChatMessage(userId, role, content) {
  try {
    const { data, error } = await supabaseAdmin
      .from('chats')
      .insert([
        {
          user_id: userId,
          role,
          content,
        }
      ])
      .select();

    if (error) {
      throw new Error(error.message);
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Helper function to get user's chat history
 * @param {string} userId - User ID
 * @param {number} limit - Number of messages to retrieve (default: 50)
 * @returns {Object} Chat history result
 */
async function getChatHistory(userId, limit = 50) {
  try {
    const { data, error } = await supabaseAdmin
      .from('chats')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true })
      .limit(limit);

    if (error) {
      throw new Error(error.message);
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Helper function to delete user's chat history
 * @param {string} userId - User ID
 * @returns {Object} Delete operation result
 */
async function deleteChatHistory(userId) {
  try {
    const { error } = await supabaseAdmin
      .from('chats')
      .delete()
      .eq('user_id', userId);

    if (error) {
      throw new Error(error.message);
    }

    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

/**
 * Generic error handler for Supabase operations
 * @param {Error} error - Error object
 * @returns {Object} Formatted error response
 */
function handleSupabaseError(error) {
  console.error('Supabase Error:', error);
  
  // Map common Supabase errors to user-friendly messages
  const errorMappings = {
    'Invalid login credentials': 'Invalid email or password',
    'User already registered': 'An account with this email already exists',
    'Email not confirmed': 'Please check your email and confirm your account',
    'Password should be at least 6 characters': 'Password must be at least 6 characters long',
  };

  const userMessage = errorMappings[error.message] || 'An unexpected error occurred';

  return {
    success: false,
    error: userMessage,
    code: 'SUPABASE_ERROR',
    details: error.message
  };
}

module.exports = {
  supabase,
  supabaseAdmin,
  signUpUser,
  signInUser,
  signOutUser,
  getUserFromToken,
  refreshAccessToken,
  saveChatMessage,
  getChatHistory,
  deleteChatHistory,
  handleSupabaseError
};
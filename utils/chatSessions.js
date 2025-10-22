const { supabase, supabaseAdmin } = require('./supabase');

/**
 * Create a new chat session
 */
async function createChatSession(userId, title = 'New Chat') {
  try {
    const { data, error } = await supabaseAdmin
      .from('chat_sessions')
      .insert([
        {
          user_id: userId,
          title: title.trim()
        }
      ])
      .select()
      .single();

    if (error) {
      console.error('Supabase error creating chat session:', error);
      return {
        success: false,
        error: 'Failed to create chat session',
        details: error.message
      };
    }

    return {
      success: true,
      data: data
    };
  } catch (error) {
    console.error('Error creating chat session:', error);
    return {
      success: false,
      error: 'Failed to create chat session',
      details: error.message
    };
  }
}

/**
 * Get all chat sessions for a user
 */
async function getChatSessions(userId, limit = 50) {
  try {
    const { data, error } = await supabaseAdmin
      .from('chat_sessions')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('Supabase error fetching chat sessions:', error);
      return {
        success: false,
        error: 'Failed to fetch chat sessions',
        details: error.message
      };
    }

    return {
      success: true,
      data: data || []
    };
  } catch (error) {
    console.error('Error fetching chat sessions:', error);
    return {
      success: false,
      error: 'Failed to fetch chat sessions',
      details: error.message
    };
  }
}

/**
 * Update a chat session
 */
async function updateChatSession(userId, sessionId, updates) {
  try {
    const { data, error } = await supabaseAdmin
      .from('chat_sessions')
      .update({
        ...updates,
        updated_at: new Date().toISOString()
      })
      .eq('id', sessionId)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) {
      console.error('Supabase error updating chat session:', error);
      return {
        success: false,
        error: 'Failed to update chat session',
        details: error.message
      };
    }

    return {
      success: true,
      data: data
    };
  } catch (error) {
    console.error('Error updating chat session:', error);
    return {
      success: false,
      error: 'Failed to update chat session',
      details: error.message
    };
  }
}

/**
 * Delete a chat session and all its messages
 */
async function deleteChatSession(userId, sessionId) {
  try {
    // First delete all messages in the session
    const { error: messagesError } = await supabaseAdmin
      .from('chats')
      .delete()
      .eq('session_id', sessionId)
      .eq('user_id', userId);

    if (messagesError) {
      console.error('Error deleting chat messages:', messagesError);
      return {
        success: false,
        error: 'Failed to delete chat messages',
        details: messagesError.message
      };
    }

    // Then delete the session
    const { error: sessionError } = await supabaseAdmin
      .from('chat_sessions')
      .delete()
      .eq('id', sessionId)
      .eq('user_id', userId);

    if (sessionError) {
      console.error('Error deleting chat session:', sessionError);
      return {
        success: false,
        error: 'Failed to delete chat session',
        details: sessionError.message
      };
    }

    return {
      success: true,
      data: { deleted: true }
    };
  } catch (error) {
    console.error('Error deleting chat session:', error);
    return {
      success: false,
      error: 'Failed to delete chat session',
      details: error.message
    };
  }
}

/**
 * Get messages for a specific chat session
 */
async function getSessionMessages(userId, sessionId, limit = 100) {
  try {
    const { data, error } = await supabaseAdmin
      .from('chats')
      .select('*')
      .eq('user_id', userId)
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true })
      .limit(limit);

    if (error) {
      console.error('Supabase error fetching session messages:', error);
      return {
        success: false,
        error: 'Failed to fetch session messages',
        details: error.message
      };
    }

    return {
      success: true,
      data: data || []
    };
  } catch (error) {
    console.error('Error fetching session messages:', error);
    return {
      success: false,
      error: 'Failed to fetch session messages',
      details: error.message
    };
  }
}

/**
 * Save a chat message to a specific session
 */
async function saveChatMessageToSession(userId, sessionId, role, content) {
  try {
    const { data, error } = await supabaseAdmin
      .from('chats')
      .insert([
        {
          user_id: userId,
          session_id: sessionId,
          role: role,
          content: content
        }
      ])
      .select();

    if (error) {
      console.error('Supabase error saving chat message:', error);
      return {
        success: false,
        error: 'Failed to save chat message',
        details: error.message
      };
    }

    return {
      success: true,
      data: data
    };
  } catch (error) {
    console.error('Error saving chat message:', error);
    return {
      success: false,
      error: 'Failed to save chat message',
      details: error.message
    };
  }
}

/**
 * Auto-generate title from first user message (fallback)
 */
function generateChatTitle(firstMessage) {
  if (!firstMessage || typeof firstMessage !== 'string') {
    return 'New Chat';
  }
  
  const title = firstMessage.trim();
  return title.length > 50 ? title.substring(0, 50) + '...' : title;
}

/**
 * Generate AI-powered chat title based on conversation context
 */
async function generateAITitle(messages) {
  try {
    console.log('generateAITitle called with', messages.length, 'messages');
    
    // Generate AI title with just 2+ messages (1 user + 1 AI minimum)
    if (!messages || messages.length < 2) {
      console.log('Not enough messages for AI title generation');
      return null;
    }

    // Get the first few messages for context
    const contextMessages = messages.slice(0, 4); // First 4 messages
    let conversationContext = '';
    
    contextMessages.forEach(msg => {
      if (msg.role === 'user') {
        conversationContext += `User: ${msg.content.substring(0, 150)}\n`;
      } else if (msg.role === 'assistant') {
        conversationContext += `Assistant: ${msg.content.substring(0, 100)}\n`;
      }
    });

    console.log('Conversation context for title generation:', conversationContext);

    // Import the AI function
    const { getChatResponse } = require('./hf');
    
    // Simplified prompt for better results
    const titlePrompt = `Create a short title (2-4 words) for this conversation:

${conversationContext}

Examples: "Python Tutorial", "React Help", "Math Problem", "Code Debug"

Title:`;

    console.log('Sending title generation prompt');

    // Get AI response for title
    const result = await getChatResponse([], titlePrompt, { maxTokens: 20, temperature: 0.1 });
    
    console.log('AI title generation result:', result);
    
    if (result.success && result.data.response) {
      let aiTitle = result.data.response.trim()
        .replace(/^["']|["']$/g, '') // Remove quotes
        .replace(/^Title:\s*/i, '') // Remove "Title:" prefix
        .replace(/[^\w\s-]/g, '') // Remove special characters except hyphens
        .replace(/\s+/g, ' ') // Normalize spaces
        .trim();
      
      console.log('Cleaned AI title:', aiTitle);
      
      // Validate and clean the title
      if (aiTitle && aiTitle.length > 2 && aiTitle.length < 50) {
        return aiTitle;
      } else {
        console.log('AI title validation failed, length:', aiTitle.length);
      }
    } else {
      console.log('AI title generation failed or empty response');
    }
    
    return null; // Fallback to existing title
  } catch (error) {
    console.error('Error generating AI title:', error);
    return null;
  }
}

module.exports = {
  createChatSession,
  getChatSessions,
  updateChatSession,
  deleteChatSession,
  getSessionMessages,
  saveChatMessageToSession,
  generateChatTitle,
  generateAITitle
};
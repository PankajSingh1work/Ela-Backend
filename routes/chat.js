const express = require('express');
const { authenticateToken } = require('../middleware/auth');
const { getChatResponse, sanitizeInput, validateChatHistory } = require('../utils/hf');
const { saveChatMessage, getChatHistory } = require('../utils/supabase');
const { validationMiddleware } = require('../utils/validation');
const {
  createChatSession,
  getChatSessions,
  updateChatSession,
  deleteChatSession,
  getSessionMessages,
  saveChatMessageToSession,
  generateChatTitle,
  generateAITitle
} = require('../utils/chatSessions');

const router = express.Router();

/**
 * POST /api/chat
 * Send a message to the AI chatbot and get a response
 */
router.post('/', 
  authenticateToken, 
  validationMiddleware({ 
    required: ['message'], 
    message: true,
    sessionId: true
  }), 
  async (req, res) => {
  try {
    const { message, sessionId } = req.body;
    const userId = req.user.id;
    
    console.log('Chat request received:', { message: message?.substring(0, 50), sessionId, userId });

    // Validate input
    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Message is required and cannot be empty',
        code: 'INVALID_MESSAGE'
      });
    }

    // Sanitize user input
    const sanitizedMessage = sanitizeInput(message);
    
    if (sanitizedMessage.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Message contains invalid content',
        code: 'INVALID_MESSAGE_CONTENT'
      });
    }

    // Handle session creation or validation
    let currentSessionId = sessionId;
    let isNewSession = false;
    
    if (!currentSessionId) {
      // Create a new session in the database
      const sessionResult = await createChatSession(userId, 'New Chat');
      if (!sessionResult.success) {
        return res.status(500).json({
          success: false,
          error: 'Failed to create chat session',
          code: 'SESSION_CREATION_ERROR'
        });
      }
      currentSessionId = sessionResult.data.id;
      isNewSession = true;
    }

    // Get session's chat history for context
    const historyResult = await getSessionMessages(userId, currentSessionId, 20);
    
    if (!historyResult.success) {
      console.error('Failed to retrieve session history:', historyResult.error);
      return res.status(500).json({
        success: false,
        error: 'Failed to retrieve chat history',
        code: 'HISTORY_RETRIEVAL_ERROR'
      });
    }

    // Validate and format chat history
    const chatHistory = validateChatHistory(historyResult.data || []);

    // Get AI response
    const aiResult = await getChatResponse(chatHistory, sanitizedMessage);
    
    if (!aiResult.success) {
      console.error('AI response generation failed:', aiResult.error);
      return res.status(500).json({
        success: false,
        error: aiResult.error || 'Failed to generate AI response',
        code: aiResult.code || 'AI_RESPONSE_ERROR'
      });
    }

    const aiResponse = aiResult.data.response;

    // Save user message to database
    const userMessageResult = await saveChatMessageToSession(userId, currentSessionId, 'user', sanitizedMessage);
    
    if (!userMessageResult.success) {
      console.error('Failed to save user message:', userMessageResult.error);
      return res.status(500).json({
        success: false,
        error: 'Failed to save message',
        code: 'MESSAGE_SAVE_ERROR'
      });
    }

    // Save AI response to database
    const aiMessageResult = await saveChatMessageToSession(userId, currentSessionId, 'assistant', aiResponse);
    
    if (!aiMessageResult.success) {
      console.error('Failed to save AI message:', aiMessageResult.error);
      return res.status(500).json({
        success: false,
        error: 'Failed to save AI response',
        code: 'AI_MESSAGE_SAVE_ERROR'
      });
    }

    // Update session title intelligently
    if (isNewSession || chatHistory.length === 0) {
      // For new sessions, use simple title from first message
      const newTitle = generateChatTitle(sanitizedMessage);
      await updateChatSession(userId, currentSessionId, { title: newTitle });
    } else if (chatHistory.length >= 1) {
      // After 2nd message (1 user + 1 AI), generate AI title
      try {
        const updatedHistory = await getSessionMessages(userId, currentSessionId, 10);
        if (updatedHistory.success && updatedHistory.data.length >= 2) {
          console.log('Attempting to generate AI title with', updatedHistory.data.length, 'messages');
          const aiTitle = await generateAITitle(updatedHistory.data);
          if (aiTitle) {
            console.log('Generated AI title:', aiTitle);
            await updateChatSession(userId, currentSessionId, { title: aiTitle });
          } else {
            console.log('AI title generation returned null');
          }
        }
      } catch (error) {
        console.error('Failed to generate AI title:', error);
        // Continue without updating title
      }
    }

    // Return successful response
    res.json({
      success: true,
      data: {
        response: aiResponse,
        message_id: aiMessageResult.data[0]?.id,
        user_message_id: userMessageResult.data[0]?.id,
        session_id: currentSessionId,
        usage: aiResult.data.usage
      }
    });

  } catch (error) {
    console.error('Chat endpoint error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      code: 'INTERNAL_SERVER_ERROR'
    });
  }
});

/**
 * GET /api/chat/sessions
 * Get all chat sessions for the user
 */
router.get('/sessions', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { limit = 50 } = req.query;

    const limitNum = parseInt(limit, 10);
    if (isNaN(limitNum) || limitNum < 1 || limitNum > 100) {
      return res.status(400).json({
        success: false,
        error: 'Limit must be a number between 1 and 100',
        code: 'INVALID_LIMIT'
      });
    }

    const result = await getChatSessions(userId, limitNum);
    
    if (!result.success) {
      console.error('Failed to retrieve chat sessions:', result.error);
      return res.status(500).json({
        success: false,
        error: 'Failed to retrieve chat sessions',
        code: 'SESSIONS_RETRIEVAL_ERROR'
      });
    }

    res.json({
      success: true,
      data: {
        sessions: result.data
      }
    });

  } catch (error) {
    console.error('Chat sessions endpoint error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      code: 'INTERNAL_SERVER_ERROR'
    });
  }
});

/**
 * POST /api/chat/sessions
 * Create a new chat session
 */
router.post('/sessions', 
  authenticateToken, 
  validationMiddleware({ 
    title: true 
  }), 
  async (req, res) => {
  try {
    const userId = req.user.id;
    const { title = 'New Chat' } = req.body;

    const result = await createChatSession(userId, title);
    
    if (!result.success) {
      console.error('Failed to create chat session:', result.error);
      return res.status(500).json({
        success: false,
        error: 'Failed to create chat session',
        code: 'SESSION_CREATION_ERROR'
      });
    }

    res.json({
      success: true,
      data: result.data
    });

  } catch (error) {
    console.error('Create chat session endpoint error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      code: 'INTERNAL_SERVER_ERROR'
    });
  }
});

/**
 * PUT /api/chat/sessions/:sessionId
 * Update a chat session (e.g., rename)
 */
router.put('/sessions/:sessionId', 
  authenticateToken, 
  validationMiddleware({ 
    required: ['title'],
    title: true 
  }), 
  async (req, res) => {
  try {
    const userId = req.user.id;
    const { sessionId } = req.params;
    const { title } = req.body;

    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Title is required and cannot be empty',
        code: 'INVALID_TITLE'
      });
    }

    const result = await updateChatSession(userId, sessionId, { title: title.trim() });
    
    if (!result.success) {
      console.error('Failed to update chat session:', result.error);
      return res.status(500).json({
        success: false,
        error: 'Failed to update chat session',
        code: 'SESSION_UPDATE_ERROR'
      });
    }

    res.json({
      success: true,
      data: result.data
    });

  } catch (error) {
    console.error('Update chat session endpoint error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      code: 'INTERNAL_SERVER_ERROR'
    });
  }
});

/**
 * DELETE /api/chat/sessions/:sessionId
 * Delete a chat session and all its messages
 */
router.delete('/sessions/:sessionId', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { sessionId } = req.params;

    const result = await deleteChatSession(userId, sessionId);
    
    if (!result.success) {
      console.error('Failed to delete chat session:', result.error);
      return res.status(500).json({
        success: false,
        error: 'Failed to delete chat session',
        code: 'SESSION_DELETE_ERROR'
      });
    }

    res.json({
      success: true,
      data: result.data
    });

  } catch (error) {
    console.error('Delete chat session endpoint error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      code: 'INTERNAL_SERVER_ERROR'
    });
  }
});

/**
 * GET /api/chat/sessions/:sessionId/messages
 * Get messages for a specific chat session
 */
router.get('/sessions/:sessionId/messages', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { sessionId } = req.params;
    const { limit = 100 } = req.query;

    const limitNum = parseInt(limit, 10);
    if (isNaN(limitNum) || limitNum < 1 || limitNum > 200) {
      return res.status(400).json({
        success: false,
        error: 'Limit must be a number between 1 and 200',
        code: 'INVALID_LIMIT'
      });
    }

    const result = await getSessionMessages(userId, sessionId, limitNum);
    
    if (!result.success) {
      console.error('Failed to retrieve session messages:', result.error);
      return res.status(500).json({
        success: false,
        error: 'Failed to retrieve session messages',
        code: 'MESSAGES_RETRIEVAL_ERROR'
      });
    }

    res.json({
      success: true,
      data: {
        messages: result.data.map(msg => ({
          id: msg.id,
          role: msg.role,
          content: msg.content,
          created_at: msg.created_at
        }))
      }
    });

  } catch (error) {
    console.error('Session messages endpoint error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      code: 'INTERNAL_SERVER_ERROR'
    });
  }
});

/**
 * GET /api/chat/history
 * Retrieve user's chat history (legacy endpoint - now returns latest session)
 */
router.get('/history', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const { limit = 50, offset = 0 } = req.query;

    // Validate query parameters
    const limitNum = parseInt(limit, 10);
    const offsetNum = parseInt(offset, 10);

    if (isNaN(limitNum) || limitNum < 1 || limitNum > 100) {
      return res.status(400).json({
        success: false,
        error: 'Limit must be a number between 1 and 100',
        code: 'INVALID_LIMIT'
      });
    }

    if (isNaN(offsetNum) || offsetNum < 0) {
      return res.status(400).json({
        success: false,
        error: 'Offset must be a non-negative number',
        code: 'INVALID_OFFSET'
      });
    }

    // Get chat history from database
    const result = await getChatHistory(userId, limitNum);
    
    if (!result.success) {
      console.error('Failed to retrieve chat history:', result.error);
      return res.status(500).json({
        success: false,
        error: 'Failed to retrieve chat history',
        code: 'HISTORY_RETRIEVAL_ERROR'
      });
    }

    // Format the response
    const messages = result.data || [];
    
    // Apply offset if specified
    const paginatedMessages = offsetNum > 0 ? messages.slice(offsetNum) : messages;

    res.json({
      success: true,
      data: {
        messages: paginatedMessages.map(msg => ({
          id: msg.id,
          role: msg.role,
          content: msg.content,
          created_at: msg.created_at
        })),
        total: messages.length,
        limit: limitNum,
        offset: offsetNum
      }
    });

  } catch (error) {
    console.error('Chat history endpoint error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      code: 'INTERNAL_SERVER_ERROR'
    });
  }
});

module.exports = router;
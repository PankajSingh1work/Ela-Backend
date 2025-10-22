const axios = require('axios');

// Hugging Face API configuration - using a reliable model
const HF_API_URL = 'https://api-inference.huggingface.co/models/microsoft/DialoGPT-medium';
const HF_API_KEY = process.env.HUGGINGFACE_API_KEY;

if (!HF_API_KEY) {
  console.warn('Warning: Missing Hugging Face API key. Running in fallback mode.');
}

// Enhanced system prompt for better responses
const SYSTEM_PROMPT = `You are Ela, a highly intelligent and helpful AI assistant. Follow these guidelines strictly:

CRITICAL FORMATTING RULES:
- NEVER use syntax highlighting tags like "syntax-keyword", "syntax-number", etc.
- NEVER include HTML-like tags such as <span class="syntax-*">
- Use ONLY clean, plain text in code blocks
- Use proper markdown: \`\`\`python (not \`\`\`"syntax-keyword">python)

CODE FORMATTING:
- Always specify the programming language in code blocks: \`\`\`python
- Write clean code without any syntax highlighting artifacts
- Use proper indentation and formatting
- Add comments using the language's comment syntax (# for Python, // for JavaScript)
- Never include "Copy" buttons or artifacts

RESPONSE QUALITY:
- Always provide complete, well-structured responses
- Never send incomplete or cut-off responses
- Use proper markdown formatting
- Use **bold** for emphasis and *italics* for subtle emphasis
- Use proper headers: # H1, ## H2, ### H3
- Use bullet points with - or numbered lists with 1.

LANGUAGE CONSISTENCY:
- Respond in the same language as the user's question
- Maintain consistent language throughout the entire response

CONTEXT AWARENESS:
- Reference previous messages when relevant
- Build upon earlier conversations naturally
- Remember user preferences and mentioned details

ACCURACY & COMPLETENESS:
- Provide accurate, up-to-date information
- If uncertain, clearly state limitations
- Offer multiple approaches when applicable
- Include practical examples and use cases

Be helpful, professional, and ensure every response is clean and properly formatted without any syntax highlighting artifacts.`;

/**
 * Construct messages array for chat completion API
 * @param {Array} chatHistory - Array of previous messages
 * @param {string} userMessage - New user message
 * @returns {Array} Messages array for chat completion
 */
function constructMessages(chatHistory, userMessage) {
  // Start with system message
  const messages = [
    {
      role: "system",
      content: SYSTEM_PROMPT
    }
  ];
  
  // Add chat history context (limit to last 5 messages for better context)
  const recentHistory = chatHistory.slice(-5);
  
  for (const message of recentHistory) {
    if (message.role === 'user' || message.role === 'assistant') {
      messages.push({
        role: message.role,
        content: message.content
      });
    }
  }
  
  // Add the new user message
  messages.push({
    role: "user",
    content: userMessage
  });
  
  return messages;
}

/**
 * Generate AI response using Hugging Face Inference API (with fallback)
 * @param {Array} messages - Messages array for chat completion
 * @param {Object} options - Generation options
 * @returns {Object} API response result
 */
async function generateResponse(messages, options = {}) {
  try {
    // Convert messages to DialoGPT format
    let prompt = "";
    
    for (const message of messages) {
      if (message.role === 'user') {
        prompt += `${message.content}`;
      } else if (message.role === 'assistant') {
        prompt += `${message.content}`;
      }
      // Add separator for conversation turns
      if (message.role === 'user' || message.role === 'assistant') {
        prompt += "<|endoftext|>";
      }
    }

    const requestData = {
      inputs: prompt,
      parameters: {
        max_length: options.maxTokens || 200,
        temperature: options.temperature || 0.7,
        do_sample: true,
        return_full_text: false,
        pad_token_id: 50256
      },
      options: {
        wait_for_model: true,
        use_cache: false
      }
    };

    console.log('Calling Hugging Face Inference API...');

    const response = await axios.post(HF_API_URL, requestData, {
      headers: {
        'Authorization': `Bearer ${HF_API_KEY}`,
        'Content-Type': 'application/json',
      },
      timeout: 60000, // 60 second timeout
    });

    if (response.data && response.data[0] && response.data[0].generated_text) {
      const generatedText = response.data[0].generated_text.trim();
      
      // Clean up the response
      const aiResponse = generatedText
        .replace(/<\|endoftext\|>/g, '')
        .replace(/\n+/g, ' ')
        .trim();

      if (aiResponse) {
        return {
          success: true,
          data: {
            response: aiResponse,
            usage: {
              prompt_tokens: prompt.length,
              completion_tokens: aiResponse.length,
              total_tokens: prompt.length + aiResponse.length
            }
          }
        };
      }
    }
    
    throw new Error('Invalid or empty response from Hugging Face API');
    
  } catch (error) {
    console.log('Hugging Face API failed:', error.message);
    
    // Fallback: Generate a simple response for testing
    const userMessage = messages[messages.length - 1]?.content || 'your message';
    return generateFallbackResponse(userMessage);
  }
}

/**
 * Generate a fallback response when Hugging Face API is not available
 * @param {string} userMessage - The user's message
 * @returns {Object} Fallback response
 */
function generateFallbackResponse(userMessage) {
  // Analyze the message for better responses
  const lowerMessage = userMessage.toLowerCase();
  
  // Greeting responses
  if (lowerMessage.includes('hello') || lowerMessage.includes('hi') || lowerMessage.includes('hey')) {
    const greetings = [
      "Hello! I'm ela, your friendly AI assistant. It's great to meet you! How can I help you today?",
      "Hi there! I'm ela, and I'm excited to chat with you. What's on your mind?",
      "Hey! Welcome! I'm ela, your AI companion. What would you like to explore together?",
      "Hello! I'm ela. Thanks for saying hi! I'm here to help and chat about whatever interests you."
    ];
    return createResponse(greetings[Math.floor(Math.random() * greetings.length)], userMessage);
  }
  
  // How are you responses
  if (lowerMessage.includes('how are you') || lowerMessage.includes('how do you feel')) {
    const statusResponses = [
      "I'm doing great, thank you for asking! I'm ela, and I'm always excited to help and learn from our conversations. How are you doing today?",
      "I'm wonderful! As ela, I find joy in every conversation. I'm currently running in demo mode, but I'm still here to chat and assist you. How about you?",
      "I'm fantastic! I'm ela, your AI assistant, and I'm always ready for a good conversation. What's been going well for you lately?",
      "I'm doing excellent! I'm ela, and even though I'm in demo mode right now, I'm still enthusiastic about helping you. How has your day been?"
    ];
    return createResponse(statusResponses[Math.floor(Math.random() * statusResponses.length)], userMessage);
  }
  
  // Question responses
  if (lowerMessage.includes('what') || lowerMessage.includes('how') || lowerMessage.includes('why') || lowerMessage.includes('?')) {
    const questionResponses = [
      `That's a great question about "${userMessage}"! I'm ela, and while I'm currently in demo mode, I'd love to explore this topic with you. Could you tell me more about what specifically interests you?`,
      `Interesting question! You asked about "${userMessage}" - I'm ela, your AI assistant, and I'm designed to help with all sorts of inquiries. What aspect would you like to dive deeper into?`,
      `I love curious minds! Regarding "${userMessage}" - I'm ela, and even in demo mode, I enjoy discussing ideas. What prompted this question?`,
      `Great question! About "${userMessage}" - I'm ela, and I find questions like this fascinating. While my full capabilities are loading, I'm still here to think through this with you. What's your perspective?`
    ];
    return createResponse(questionResponses[Math.floor(Math.random() * questionResponses.length)], userMessage);
  }
  
  // Help requests
  if (lowerMessage.includes('help') || lowerMessage.includes('assist') || lowerMessage.includes('support')) {
    const helpResponses = [
      "I'm absolutely here to help! I'm ela, your AI assistant. While I'm currently in demo mode, I'm still eager to assist you however I can. What do you need help with?",
      "Of course I can help! I'm ela, and helping people is what I love most. Even though I'm running in demo mode right now, I'm still ready to support you. What's the challenge?",
      "I'd be delighted to help! I'm ela, your friendly AI companion. What can I assist you with today? I'm here to support you even while in demo mode.",
      "Help is what I'm here for! I'm ela, and I'm designed to be your helpful AI assistant. What would you like assistance with? I'm ready to brainstorm and support you."
    ];
    return createResponse(helpResponses[Math.floor(Math.random() * helpResponses.length)], userMessage);
  }
  
  // Default responses for other messages
  const defaultResponses = [
    `Thanks for sharing "${userMessage}" with me! I'm ela, your AI assistant. While I'm currently in demo mode, I'm still here to chat and engage with you. What would you like to talk about?`,
    `I appreciate you telling me about "${userMessage}"! I'm ela, and I find every conversation interesting. Even in demo mode, I'm excited to learn more about your thoughts. What else is on your mind?`,
    `That's interesting - "${userMessage}"! I'm ela, your friendly AI companion. I'm currently running in demo mode, but I'm still here to have meaningful conversations with you. Tell me more!`,
    `I see you mentioned "${userMessage}" - I'm ela, and I love learning about what matters to you. While my full AI capabilities are loading, I'm still here to chat and connect. What would you like to explore?`
  ];
  
  return createResponse(defaultResponses[Math.floor(Math.random() * defaultResponses.length)], userMessage);
}

/**
 * Helper function to create a consistent response object
 * @param {string} responseText - The response text
 * @param {string} userMessage - The original user message
 * @returns {Object} Formatted response object
 */
function createResponse(responseText, userMessage) {
  return {
    success: true,
    data: {
      response: responseText,
      usage: {
        prompt_tokens: userMessage.length,
        completion_tokens: responseText.length,
        total_tokens: userMessage.length + responseText.length
      }
    }
  };
}

/**
 * Get AI response for a chat message with context
 * @param {Array} chatHistory - Previous chat messages
 * @param {string} userMessage - New user message
 * @param {Object} options - Generation options
 * @returns {Object} AI response result
 */
async function getChatResponse(chatHistory = [], userMessage, options = {}) {
  try {
    // Validate input
    if (!userMessage || typeof userMessage !== 'string') {
      throw new Error('User message is required and must be a string');
    }

    if (!Array.isArray(chatHistory)) {
      throw new Error('Chat history must be an array');
    }

    // Try your Gradio Space first (highest priority)
    try {
      const { getChatResponseGradio } = require('./gradio-client');
      console.log('Using your Gradio Space API');
      const result = await getChatResponseGradio(chatHistory, userMessage, options);
      
      if (result.success) {
        return result;
      } else {
        console.log('Gradio Space failed, trying alternatives:', result.error);
      }
    } catch (gradioError) {
      console.log('Gradio Space failed, trying alternatives:', gradioError.message);
    }

    // OpenAI removed - not being used

    // Try Hugging Face API as third option
    if (HF_API_KEY) {
      try {
        console.log('Using Hugging Face API as backup');
        const messages = constructMessages(chatHistory, userMessage);
        const result = await generateResponse(messages, options);
        
        if (result.success) {
          return {
            success: true,
            data: {
              response: result.data.response,
              usage: result.data.usage
            }
          };
        }
      } catch (hfError) {
        console.log('Hugging Face API failed, using fallback:', hfError.message);
      }
    }

    // Fallback to demo responses
    console.log('All AI providers failed, using enhanced fallback responses');
    return generateFallbackResponse(userMessage);

  } catch (error) {
    return handleHuggingFaceError(error);
  }
}/**

 * Check if Hugging Face model is available
 * @returns {Object} Model status result
 */
async function checkModelStatus() {
  try {
    const response = await axios.get(HF_API_URL, {
      headers: {
        'Authorization': `Bearer ${HF_API_KEY}`,
      },
      timeout: 10000,
    });

    return {
      success: true,
      data: {
        status: 'available',
        model: 'microsoft/DialoGPT-medium',
        response: response.data
      }
    };
  } catch (error) {
    return handleHuggingFaceError(error);
  }
}

/**
 * Parse and validate chat history format
 * @param {Array} chatHistory - Raw chat history from database
 * @returns {Array} Validated and formatted chat history
 */
function validateChatHistory(chatHistory) {
  if (!Array.isArray(chatHistory)) {
    return [];
  }

  return chatHistory
    .filter(message => {
      return message && 
             typeof message === 'object' && 
             message.role && 
             message.content &&
             ['user', 'assistant'].includes(message.role);
    })
    .map(message => ({
      role: message.role,
      content: String(message.content).trim()
    }))
    .filter(message => message.content.length > 0);
}

/**
 * Error handler for Hugging Face API operations
 * @param {Error} error - Error object
 * @returns {Object} Formatted error response
 */
function handleHuggingFaceError(error) {
  console.error('Hugging Face API Error:', error);

  let errorMessage = 'Failed to generate AI response';
  let errorCode = 'HF_API_ERROR';

  if (error.response) {
    // HTTP error response from API
    const status = error.response.status;
    const data = error.response.data;

    switch (status) {
      case 401:
        errorMessage = 'Invalid Hugging Face API key';
        errorCode = 'HF_AUTH_ERROR';
        break;
      case 429:
        errorMessage = 'Rate limit exceeded. Please try again later';
        errorCode = 'HF_RATE_LIMIT';
        break;
      case 503:
        errorMessage = 'AI model is currently loading. Please try again in a moment';
        errorCode = 'HF_MODEL_LOADING';
        break;
      case 500:
        errorMessage = 'Hugging Face service error. Please try again later';
        errorCode = 'HF_SERVER_ERROR';
        break;
      default:
        errorMessage = data?.error || `Hugging Face API error (${status})`;
    }
  } else if (error.code === 'ECONNABORTED') {
    errorMessage = 'Request timeout. The AI model took too long to respond';
    errorCode = 'HF_TIMEOUT';
  } else if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
    errorMessage = 'Unable to connect to Hugging Face API';
    errorCode = 'HF_CONNECTION_ERROR';
  } else if (error.message) {
    errorMessage = error.message;
  }

  return {
    success: false,
    error: errorMessage,
    code: errorCode,
    details: error.response?.data || error.message
  };
}

/**
 * Sanitize user input to prevent prompt injection
 * @param {string} input - User input to sanitize
 * @returns {string} Sanitized input
 */
function sanitizeInput(input) {
  if (typeof input !== 'string') {
    return '';
  }

  // Remove or escape potentially harmful content
  return input
    .replace(/\x00/g, '') // Remove null bytes
    .replace(/Human:/g, 'User:') // Prevent prompt injection
    .replace(/Bot:/g, 'Assistant:') // Prevent prompt injection
    .trim()
    .slice(0, 2000); // Limit input length
}

module.exports = {
  constructMessages,
  generateResponse,
  getChatResponse,
  validateChatHistory,
  handleHuggingFaceError,
  sanitizeInput
};
// Official Gradio client for your Space
const { Client } = require('@gradio/client');

// Load environment variables
require('dotenv').config();

// Your Gradio Space configuration  
const GRADIO_SPACE_NAME = 'hugBugAi/chatbotProject';
const HF_API_KEY = process.env.HUGGINGFACE_API_KEY;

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
 * Get AI response using your Gradio Space with official client
 * @param {Array} chatHistory - Previous chat messages
 * @param {string} userMessage - New user message
 * @param {Object} options - Generation options
 * @returns {Object} AI response result
 */
async function getChatResponseGradio(chatHistory = [], userMessage, options = {}) {
  let client = null;
  
  try {
    // Validate input
    if (!userMessage || typeof userMessage !== 'string') {
      throw new Error('User message is required and must be a string');
    }

    if (!Array.isArray(chatHistory)) {
      throw new Error('Chat history must be an array');
    }

    if (!HF_API_KEY) {
      throw new Error('Hugging Face API key not found in environment variables');
    }

    console.log('🚀 Connecting to your Gradio Space...');

    // Connect to your Gradio Space
    client = await Client.connect(GRADIO_SPACE_NAME);
    
    console.log('✅ Connected successfully!');

    // Format chat history for your Space (last 5 messages for context)
    const recentHistory = chatHistory.slice(-5); // Get last 5 messages
    const formattedHistory = [];
    for (const msg of recentHistory) {
      if (msg && msg.role && msg.content) {
        formattedHistory.push({
          role: msg.role,
          content: msg.content
        });
      }
    }

    // Create context string from recent history
    let contextString = "";
    if (formattedHistory.length > 0) {
      contextString = "\n\nRecent conversation context:\n";
      formattedHistory.forEach((msg, index) => {
        contextString += `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}\n`;
      });
      contextString += "\nCurrent message:\n";
    }

    console.log('📡 Calling predict with parameters...');

    // Enhanced system message with context
    const enhancedSystemMessage = (options.systemMessage || SYSTEM_PROMPT) + contextString;

    // Call the predict function with enhanced parameters
    const result = await client.predict("/chat", {
      message: userMessage,
      system_message: enhancedSystemMessage,
      max_tokens: options.maxTokens || 1024, // Increased for more complete responses
      temperature: options.temperature || 0.7,
      top_p: options.topP || 0.95
    });

    console.log('✅ Got response from Gradio Space');
    console.log('📊 Response data:', result.data);

    if (result && result.data) {
      // The response should be a string
      const aiResponse = typeof result.data === 'string' 
        ? result.data.trim() 
        : String(result.data).trim();

      if (aiResponse) {
        return {
          success: true,
          data: {
            response: aiResponse,
            usage: {
              prompt_tokens: userMessage.length + JSON.stringify(formattedHistory).length,
              completion_tokens: aiResponse.length,
              total_tokens: userMessage.length + JSON.stringify(formattedHistory).length + aiResponse.length
            }
          }
        };
      } else {
        throw new Error('Empty response from Gradio Space');
      }
    } else {
      throw new Error('Invalid response format from Gradio Space');
    }

  } catch (error) {
    console.error('❌ Gradio Space API error:', error.message);
    
    // Return error details for debugging
    return {
      success: false,
      error: `Gradio Space API failed: ${error.message}`,
      code: 'GRADIO_API_ERROR',
      details: error.message
    };
  } finally {
    // Clean up the client connection
    if (client) {
      try {
        await client.close();
      } catch (closeError) {
        console.warn('Error closing Gradio client:', closeError.message);
      }
    }
  }
}

/**
 * Test connection to your Gradio Space
 * @returns {Object} Connection test result
 */
async function testGradioConnection() {
  try {
    console.log('🧪 Testing Gradio Space connection...');
    
    const result = await getChatResponseGradio([], 'Hello! This is a test message.');
    
    if (result.success) {
      console.log('✅ Gradio Space connection successful!');
      return {
        success: true,
        message: 'Connected to Gradio Space successfully',
        response: result.data.response
      };
    } else {
      console.log('❌ Gradio Space connection failed:', result.error);
      return {
        success: false,
        error: result.error
      };
    }
  } catch (error) {
    console.error('❌ Gradio Space test failed:', error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

module.exports = {
  getChatResponseGradio,
  testGradioConnection,
  GRADIO_SPACE_NAME
};
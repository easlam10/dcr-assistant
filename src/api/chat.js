/**
 * Chat API endpoint that uses the MCP server and reasoning model
 */

import express from 'express';
import MCPServer from '../mcp/server.js';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Initialize MCP server
const mcpServer = new MCPServer();
let isServerReady = false;

// Initialize server on startup
mcpServer.initialize()
  .then(() => {
    isServerReady = true;
    console.log("✅ Chat API ready");
  })
  .catch(error => {
    console.error("❌ Failed to initialize chat API:", error.message);
  });

// Middleware to check if server is ready
const checkServerReady = (req, res, next) => {
  if (!isServerReady) {
    return res.status(503).json({
      error: "Server is not ready",
      message: "The AI reasoning model is still initializing. Please try again in a moment."
    });
  }
  next();
};

/**
 * POST /api/chat
 * Main chat endpoint that processes user queries
 */
router.post('/chat', checkServerReady, async (req, res) => {
  try {
    const { message, conversationId, conversationHistory = [] } = req.body;
    
    if (!message) {
      return res.status(400).json({
        error: "Message is required",
        message: "Please provide a message to process"
      });
    }

    // Generate request ID
    const requestId = uuidv4();
    
    // Create connection if not exists
    if (!conversationId) {
      const newConnectionId = uuidv4();
      mcpServer.createConnection(newConnectionId);
    }

    // Process the query through MCP server
    const request = {
      id: requestId,
      method: 'process_query',
      params: {
        query: message,
        conversationHistory
      }
    };

    const response = await mcpServer.handleRequest(request);
    
    if (!response.success) {
      return res.status(500).json({
        error: "Processing failed",
        message: response.error.message,
        requestId
      });
    }

    // Return the response
    res.json({
      success: true,
      requestId,
      conversationId: conversationId || uuidv4(),
      response: response.result,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error("❌ Chat API error:", error.message);
    res.status(500).json({
      error: "Internal server error",
      message: "An unexpected error occurred while processing your request"
    });
  }
});

/**
 * GET /api/chat/memory
 * Get conversation memory
 */
router.get('/chat/memory', checkServerReady, async (req, res) => {
  try {
    const request = {
      id: uuidv4(),
      method: 'get_conversation_memory',
      params: {}
    };

    const response = await mcpServer.handleRequest(request);
    
    if (!response.success) {
      return res.status(500).json({
        error: "Failed to get memory",
        message: response.error.message
      });
    }

    res.json({
      success: true,
      memory: response.result.memory,
      count: response.result.count
    });

  } catch (error) {
    console.error("❌ Memory API error:", error.message);
    res.status(500).json({
      error: "Internal server error",
      message: "Failed to retrieve conversation memory"
    });
  }
});

/**
 * DELETE /api/chat/memory
 * Clear conversation memory
 */
router.delete('/chat/memory', checkServerReady, async (req, res) => {
  try {
    const request = {
      id: uuidv4(),
      method: 'clear_memory',
      params: {}
    };

    const response = await mcpServer.handleRequest(request);
    
    if (!response.success) {
      return res.status(500).json({
        error: "Failed to clear memory",
        message: response.error.message
      });
    }

    res.json({
      success: true,
      message: "Conversation memory cleared"
    });

  } catch (error) {
    console.error("❌ Clear memory API error:", error.message);
    res.status(500).json({
      error: "Internal server error",
      message: "Failed to clear conversation memory"
    });
  }
});

/**
 * POST /api/chat/search
 * Search for tables based on query
 */
router.post('/chat/search', checkServerReady, async (req, res) => {
  try {
    const { query, limit = 5 } = req.body;
    
    if (!query) {
      return res.status(400).json({
        error: "Query is required",
        message: "Please provide a search query"
      });
    }

    const request = {
      id: uuidv4(),
      method: 'search_tables',
      params: { query, limit }
    };

    const response = await mcpServer.handleRequest(request);
    
    if (!response.success) {
      return res.status(500).json({
        error: "Search failed",
        message: response.error.message
      });
    }

    res.json({
      success: true,
      results: response.result.results,
      count: response.result.count,
      query: response.result.query
    });

  } catch (error) {
    console.error("❌ Search API error:", error.message);
    res.status(500).json({
      error: "Internal server error",
      message: "Failed to search tables"
    });
  }
});

/**
 * GET /api/chat/status
 * Get server status
 */
router.get('/chat/status', (req, res) => {
  try {
    const status = mcpServer.getStatus();
    res.json({
      success: true,
      status,
      isReady: isServerReady
    });
  } catch (error) {
    console.error("❌ Status API error:", error.message);
    res.status(500).json({
      error: "Internal server error",
      message: "Failed to get server status"
    });
  }
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log("🔄 Shutting down chat API...");
  try {
    await mcpServer.shutdown();
    process.exit(0);
  } catch (error) {
    console.error("❌ Error during shutdown:", error.message);
    process.exit(1);
  }
});

export default router;

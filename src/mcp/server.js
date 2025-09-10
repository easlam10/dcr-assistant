/**
 * MCP (Model Context Protocol) Server for DCR Assistant
 * Handles communication between the reasoning model and external tools
 */

import ReasoningModel from "../ai/reasoningModel.js";
import { EventEmitter } from "events";

class MCPServer extends EventEmitter {
  constructor() {
    super();
    this.reasoningModel = new ReasoningModel();
    this.isInitialized = false;
    this.activeConnections = new Map();
  }

  /**
   * Initialize the MCP server
   */
  async initialize() {
    try {
      console.log("🚀 Initializing MCP Server...");
      await this.reasoningModel.initialize();
      this.isInitialized = true;
      console.log("✅ MCP Server initialized successfully");
      this.emit("initialized");
    } catch (error) {
      console.error("❌ Failed to initialize MCP Server:", error.message);
      this.emit("error", error);
      throw error;
    }
  }

  /**
   * Handle incoming requests
   */
  async handleRequest(request) {
    if (!this.isInitialized) {
      throw new Error("MCP Server not initialized");
    }

    const { id, method, params } = request;

    try {
      let result;

      switch (method) {
        case "process_query":
          result = await this.processQuery(params);
          break;

        case "get_conversation_memory":
          result = await this.getConversationMemory(params);
          break;

        case "clear_memory":
          result = await this.clearMemory(params);
          break;

        case "get_table_info":
          result = await this.getTableInfo(params);
          break;

        case "search_tables":
          result = await this.searchTables(params);
          break;

        default:
          throw new Error(`Unknown method: ${method}`);
      }

      return {
        id,
        result,
        success: true,
      };
    } catch (error) {
      console.error(`❌ Error handling request ${method}:`, error.message);
      return {
        id,
        error: {
          code: -32603,
          message: error.message,
        },
        success: false,
      };
    }
  }

  /**
   * Process a user query
   */
  async processQuery(params) {
    const { query, conversationHistory = [] } = params;

    if (!query) {
      throw new Error("Query parameter is required");
    }

    const result = await this.reasoningModel.processQuery(
      query,
      conversationHistory
    );

    // Emit event for logging/monitoring
    this.emit("query_processed", {
      query,
      toolUsed: result.toolUsed,
      timestamp: new Date(),
    });

    return result;
  }

  /**
   * Get conversation memory
   */
  async getConversationMemory(params) {
    const memory = this.reasoningModel.getConversationMemory();
    return {
      memory,
      count: memory.length,
    };
  }

  /**
   * Clear conversation memory
   */
  async clearMemory(params) {
    this.reasoningModel.clearConversationMemory();
    this.emit("memory_cleared");
    return { success: true };
  }

  /**
   * Get information about a specific table
   */
  async getTableInfo(params) {
    const { tableName } = params;

    if (!tableName) {
      throw new Error("Table name is required");
    }

    // This would typically query the MongoDB collection for table info
    // For now, return a placeholder
    return {
      tableName,
      description: "Table information would be retrieved from MongoDB",
      hasEmbedding: true,
    };
  }

  /**
   * Search for tables based on query
   */
  async searchTables(params) {
    const { query, limit = 5 } = params;

    if (!query) {
      throw new Error("Search query is required");
    }

    // Generate embedding for search query
    const queryEmbedding = await this.reasoningModel.generateEmbedding(query);

    // Find similar tables
    const similarTables = await this.reasoningModel.findSimilarTables(
      queryEmbedding,
      limit
    );

    return {
      query,
      results: similarTables,
      count: similarTables.length,
    };
  }

  /**
   * Create a new connection
   */
  createConnection(connectionId) {
    const connection = {
      id: connectionId,
      createdAt: new Date(),
      lastActivity: new Date(),
    };

    this.activeConnections.set(connectionId, connection);
    this.emit("connection_created", connection);

    return connection;
  }

  /**
   * Remove a connection
   */
  removeConnection(connectionId) {
    const connection = this.activeConnections.get(connectionId);
    if (connection) {
      this.activeConnections.delete(connectionId);
      this.emit("connection_removed", connection);
    }
  }

  /**
   * Get server status
   */
  getStatus() {
    return {
      isInitialized: this.isInitialized,
      activeConnections: this.activeConnections.size,
      uptime: process.uptime(),
      memory: process.memoryUsage(),
    };
  }

  /**
   * Shutdown the server
   */
  async shutdown() {
    try {
      console.log("🔄 Shutting down MCP Server...");

      // Close all connections
      this.activeConnections.clear();

      // Close reasoning model
      await this.reasoningModel.close();

      this.isInitialized = false;
      this.emit("shutdown");

      console.log("✅ MCP Server shutdown complete");
    } catch (error) {
      console.error("❌ Error during shutdown:", error.message);
      throw error;
    }
  }
}

export default MCPServer;

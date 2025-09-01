/**
 * SQL Processor Module
 *
 * This module orchestrates the SQL processing pipeline using the new approach:
 * 1. Analyze schema with Gemini
 * 2. Generate SQL query with GPT
 * 3. Execute SQL query
 * 4. Generate natural language response with Gemini
 */
import { analyzeSchemaForQuery } from "./simpleVectorSchemaAnalyzer";
import { generateSQLQuery, executeSQLQuerySafely } from "./queryBuilder";
import { generateNaturalLanguageResponse } from "./responseGenerator";
import { enhancedConversationManager } from "./enhancedConversationManager";

/**
 * Process a user message and generate a response
 * @param {string} message - User's message
 * @param {string} conversationId - Conversation ID
 * @returns {Promise<Object>} Processing result
 */
export async function processMessage(message, conversationId) {
  try {
    console.log(`📝 Processing user message: "${message}"`);

    // Add user message to enhanced conversation manager
    enhancedConversationManager.addMessage(conversationId, "user", message);

    // Get enhanced context for query generation
    let queryContext = enhancedConversationManager.getQueryContext(
      conversationId,
      message
    );
    console.log(`🔍 Initial query context:`, queryContext);

    // Step 1: Analyze schema with Gemini
    console.log("🚀 Starting SQL processing pipeline...");
    console.log("🔍 Step 1: Analyzing schema...");
    const schemaAnalysis = await analyzeSchemaForQuery(message);

    // Log the final query context
    console.log(`🔍 Final query context:`, queryContext);

    if (!schemaAnalysis.success) {
      throw new Error(`Schema analysis failed: ${schemaAnalysis.reason}`);
    }

    // Step 2: Generate SQL query with GPT
    console.log("🔍 Step 2: Generating SQL query...");

    const sqlGenerationResult = await generateSQLQuery(
      message,
      schemaAnalysis.schemaAnalysis,
      queryContext
    );

    if (!sqlGenerationResult.success) {
      throw new Error(`SQL generation failed: ${sqlGenerationResult.reason}`);
    }

    // Step 3: Execute SQL query
    console.log("🔍 Step 3: Executing SQL query...");
    const executionResult = await executeSQLQuerySafely(
      sqlGenerationResult.query
    );

    if (!executionResult.success) {
      throw new Error(`Query execution failed: ${executionResult.reason}`);
    }

    // Step 4: Generate natural language response with Gemini
    console.log("🔍 Step 4: Generating natural language response...");
    const naturalLanguageResponse = await generateNaturalLanguageResponse(
      message,
      executionResult.query,
      executionResult,
      queryContext
    );

    // Add assistant response to conversation manager
    enhancedConversationManager.addMessage(
      conversationId,
      "assistant",
      naturalLanguageResponse,
      {
        relevantTables: schemaAnalysis.schemaAnalysis.relevantTables.map(
          (t) => t.name
        ),
        rowCount: executionResult.rowCount,
        queryType: executionResult.queryType,
      }
    );

    // Get session stats for metadata
    const sessionStats =
      enhancedConversationManager.getSessionStats(conversationId);

    console.log("✅ Message processed successfully");

    return {
      response: naturalLanguageResponse,
      metadata: {
        conversationId,
        timestamp: new Date().toISOString(),
        mode: "sql",
        cached: false,
        contextUsed: !!queryContext,
        entitiesTracked: [],
        conversationLength: sessionStats?.totalMessages || 0,
        currentTopic: sessionStats?.currentTopic || null,
        rowCount: executionResult.rowCount,
        enhancedContext: true,
      },
    };
  } catch (error) {
    console.error(`❌ Failed to process message: ${error.message}`);

    // Add error response to conversation manager
    const errorMessage = `I'm sorry, but I encountered an error while processing your request: ${error.message}`;
    enhancedConversationManager.addMessage(
      conversationId,
      "assistant",
      errorMessage,
      {
        error: true,
        errorMessage: error.message,
      }
    );

    return {
      response: `I'm sorry, but I encountered an error while processing your request: ${error.message}`,
      error: error.message,
      metadata: {
        conversationId,
        timestamp: new Date().toISOString(),
        mode: "error",
        errorType: error.name,
        errorMessage: error.message,
      },
    };
  }
}

/**
 * Initialize the SQL processor
 * This is a no-op since we don't need to preload anything
 */
export function initialize() {
  console.log("🚀 Initializing SQL processor...");
  return Promise.resolve(true);
}

/**
 * Get a list of all conversation sessions
 * @param {number} limit - Maximum number of sessions to return
 * @returns {Promise<Array>} List of sessions
 */
export async function listSessions(limit = 10) {
  try {
    // Get sessions from enhanced conversation manager
    const sessions = Array.from(enhancedConversationManager.sessions.values())
      .slice(0, limit)
      .map((session) => ({
        id: session.id,
        totalMessages: session.metadata.totalMessages,
        currentTopic: session.context.currentTopic,
        lastActivity: session.metadata.lastActivity,
        entityCount: session.context.entityMentions.size,
      }));

    return sessions;
  } catch (error) {
    console.error(`❌ Error listing sessions: ${error.message}`);
    return [];
  }
}

/**
 * Get conversation history for a specific conversation
 * @param {string} conversationId - Conversation ID
 * @returns {Promise<Array>} Conversation messages
 */
export async function getConversationHistory(conversationId) {
  try {
    // Get conversation from enhanced conversation manager
    const session = enhancedConversationManager.sessions.get(conversationId);
    if (!session) return [];

    return session.messages.map((msg) => ({
      role: msg.role,
      content: msg.content,
      timestamp: msg.timestamp,
      metadata: msg.metadata,
    }));
  } catch (error) {
    console.error(`❌ Error getting conversation history: ${error.message}`);
    return [];
  }
}

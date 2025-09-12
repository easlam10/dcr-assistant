/**
 * New Reasoning Model using Semantic Question Matching
 * Uses GPT-4o for semantic understanding and question matching
 */

import SemanticQuestionMatcher from "../lib/semanticQuestionMatcher.js";
import SQLQueryGenerator from "../lib/sqlQueryGenerator.js";

class ReasoningModel {
  constructor(aiModel = "claude-sonnet-4-20250514") {
    this.questionMatcher = null;
    this.sqlGenerator = null;
    this.conversationMemory = [];
    this.aiModel = aiModel; // "gpt-4o" or "claude-sonnet-4-20250514"
  }

  /**
   * Initialize the reasoning model
   */
  async initialize() {
    try {
      console.log("🚀 Initializing New Reasoning Model...");

      // Initialize semantic question matcher with selected AI model
      this.questionMatcher = new SemanticQuestionMatcher(this.aiModel);
      await this.questionMatcher.initialize();

      // Initialize SQL query generator with selected AI model
      this.sqlGenerator = new SQLQueryGenerator(this.aiModel);
      await this.sqlGenerator.initialize();

      console.log("✅ New Reasoning Model initialized successfully");
    } catch (error) {
      console.error(
        "❌ Failed to initialize New Reasoning Model:",
        error.message
      );
      throw error;
    }
  }

  /**
   * Main reasoning function that processes user queries
   */
  async processQuery(userQuery, conversationHistory = []) {
    try {
      // Add to conversation memory
      this.conversationMemory.push({
        role: "user",
        content: userQuery,
        timestamp: new Date(),
      });

      console.log(`🔍 Processing query: "${userQuery}"`);

      // Step 1: Semantic question matching
      const matchResult = await this.questionMatcher.matchQuestion(userQuery);

      // Log AI response format for every question
      console.log("🤖 AI Response Format for Question Matching:");
      console.log(JSON.stringify(matchResult, null, 2));

      let response;
      let toolUsed = "unknown";

      // Step 2: Process based on match result - ONLY proceed with SQL generation for exact matches
      if (
        matchResult.question_type === "exact_match" &&
        matchResult.primary_match &&
        matchResult.primary_match.confidence >= 95
      ) {
        console.log(
          `🎯 Exact match found: ${matchResult.primary_match.question_id} (${matchResult.primary_match.confidence}%)`
        );
        console.log("✅ Proceeding with SQL generation for exact match");
        response = await this.processExactMatch(userQuery, matchResult);
        toolUsed = "exact_match";
      } else if (
        matchResult.question_type === "parameter_variation" &&
        matchResult.primary_match
      ) {
        console.log(
          `🎯 Parameter variation found: ${matchResult.primary_match.question_id} (${matchResult.primary_match.confidence}%)`
        );
        console.log(
          "⚠️ Parameter variation - showing hardcoded response instead of proceeding to SQL generation"
        );
        response = await this.processParameterVariation(userQuery, matchResult);
        toolUsed = "parameter_variation";
      } else if (
        matchResult.question_type === "combined_query" &&
        matchResult.primary_match
      ) {
        console.log(
          `🎯 Combined query: ${matchResult.primary_match.question_id} (${matchResult.primary_match.confidence}%)`
        );
        console.log(
          "⚠️ Combined query - showing hardcoded response instead of proceeding to SQL generation"
        );
        response = await this.processCombinedQuery(userQuery, matchResult);
        toolUsed = "combined_query";
      } else if (
        matchResult.question_type === "mixed_query" &&
        matchResult.primary_match
      ) {
        console.log(
          `🎯 Mixed query: ${matchResult.primary_match.question_id} (${matchResult.primary_match.confidence}%)`
        );
        console.log(
          "⚠️ Mixed query - showing hardcoded response instead of proceeding to SQL generation"
        );
        response = await this.processMixedQuery(userQuery, matchResult);
        toolUsed = "mixed_query";
      } else {
        console.log("❌ No meaningful match found");
        console.log(
          "⚠️ Out of scope - showing hardcoded response instead of proceeding to SQL generation"
        );
        response = await this.processOutOfScope(userQuery, matchResult);
        toolUsed = "out_of_scope";
      }

      // Add response to conversation memory
      this.conversationMemory.push({
        role: "assistant",
        content: response,
        timestamp: new Date(),
      });

      return {
        response,
        matchedQuestion: matchResult.primary_match?.question_id || null,
        confidence: matchResult.primary_match?.confidence || 0,
        toolUsed,
        matchResult,
      };
    } catch (error) {
      console.error("❌ Error processing query:", error.message);
      return {
        response:
          "I apologize, but I encountered an error processing your request. Please try again.",
        matchedQuestion: null,
        confidence: 0,
        toolUsed: "error",
        error: error.message,
      };
    }
  }

  /**
   * Process exact match (95%+ confidence)
   */
  async processExactMatch(userQuery, matchResult) {
    try {
      console.log("🎯 Processing exact match...");

      // Get the matched question details
      const questionDetails = await this.getQuestionDetails(
        matchResult.primary_match.question_id
      );
      if (!questionDetails) {
        return "I found a match but couldn't retrieve the question details. Please try again.";
      }

      // Get table data for the question
      const tableData = await this.questionMatcher.getTableDataForQuestion(
        matchResult.primary_match.question_id,
        questionDetails.tables
      );

      if (tableData.length === 0) {
        return "I found a match but couldn't retrieve the required table data. Please try again.";
      }

      // Generate SQL query
      const sqlQuery = await this.sqlGenerator.generateSQLQuery(
        userQuery,
        {
          question_id: matchResult.primary_match.question_id,
          question: questionDetails.question,
          description: questionDetails.description,
          sql_hint: questionDetails.sqlHint,
          confidence: matchResult.primary_match.confidence,
        },
        tableData
      );

      // Execute SQL query
      const queryResult = await this.sqlGenerator.executeSQLQuery(sqlQuery);

      // Generate natural language response
      const response = await this.sqlGenerator.generateNaturalResponse(
        userQuery,
        queryResult,
        {
          question: questionDetails.question,
          description: questionDetails.description,
          confidence: matchResult.primary_match.confidence,
        },
        tableData
      );

      return response;
    } catch (error) {
      console.error("❌ Error processing exact match:", error.message);
      return `I found a match but encountered an error: ${error.message}`;
    }
  }

  /**
   * Process parameter variation (70-94% confidence) - Show hardcoded response only
   */
  async processParameterVariation(userQuery, matchResult) {
    try {
      console.log(
        "🎯 Processing parameter variation - showing hardcoded response..."
      );

      // Return simple hardcoded response for parameter variation
      return "This is a parameter variation query. Right now our developers are working on solving these types of queries. Please try rephrasing your question for an exact match to get immediate results.";
    } catch (error) {
      console.error("❌ Error processing parameter variation:", error.message);
      return "This is a parameter variation query. Right now our developers are working on solving these types of queries.";
    }
  }

  /**
   * Process mixed query (some match, some require schema analysis) - Show hardcoded response only
   */
  async processMixedQuery(userQuery, matchResult) {
    try {
      console.log("🎯 Processing mixed query - showing hardcoded response...");

      // Return simple hardcoded response for mixed query
      return "This is a mixed query. Right now our developers are working on solving these types of queries. Please try breaking your question into separate, more specific questions for immediate results.";
    } catch (error) {
      console.error("❌ Error processing mixed query:", error.message);
      return "This is a mixed query. Right now our developers are working on solving these types of queries.";
    }
  }

  /**
   * Process combined query (multiple intents) - Show hardcoded response only
   */
  async processCombinedQuery(userQuery, matchResult) {
    try {
      console.log(
        "🎯 Processing combined query - showing hardcoded response..."
      );

      // Return simple hardcoded response for combined query
      return "This is a combined query. Right now our developers are working on solving these types of queries. Please try breaking your question into separate, more specific questions for immediate results.";
    } catch (error) {
      console.error("❌ Error processing combined query:", error.message);
      return "This is a combined query. Right now our developers are working on solving these types of queries.";
    }
  }

  /**
   * Process out of scope query - Show hardcoded response only
   */
  async processOutOfScope(userQuery, matchResult) {
    try {
      console.log(
        "❌ Processing out of scope query - showing hardcoded response..."
      );

      // Return simple hardcoded response for out of scope query
      return "This is an out of scope query. Right now our developers are working on solving these types of queries. Please try asking about student data, attendance, faculty information, or other educational institution topics that we currently support.";
    } catch (error) {
      console.error("❌ Error processing out of scope query:", error.message);
      return "This is an out of scope query. Right now our developers are working on solving these types of queries.";
    }
  }

  /**
   * Get question details from MongoDB
   */
  async getQuestionDetails(questionId) {
    try {
      const db = this.questionMatcher.mongoClient.db("dcr-assistant");
      const collection = db.collection("question_embeddings");

      const question = await collection.findOne({ questionId: questionId });
      return question;
    } catch (error) {
      console.error("❌ Error getting question details:", error.message);
      return null;
    }
  }

  /**
   * Get conversation memory
   */
  getConversationMemory() {
    return this.conversationMemory;
  }

  /**
   * Clear conversation memory
   */
  clearConversationMemory() {
    this.conversationMemory = [];
  }

  /**
   * Close connections
   */
  async close() {
    try {
      if (this.questionMatcher) {
        await this.questionMatcher.close();
        console.log("🔌 Question Matcher closed");
      }
      if (this.sqlGenerator) {
        await this.sqlGenerator.close();
        console.log("🔌 SQL Generator closed");
      }
    } catch (error) {
      console.error("❌ Error closing connections:", error.message);
    }
  }
}

export default ReasoningModel;

/**
 * Top-level reasoning model that decides between SQL tool and memory tool
 * Uses Gemini 2.0 Flash for intent detection and SQL query building
 */

import { MongoClient } from "mongodb";
import mysql from "mysql2/promise";
import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";

dotenv.config();

// Configuration
const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = "dcr-assistant";
const TABLE_COLLECTION_NAME = "table_embeddings";
const QUESTION_COLLECTION_NAME = "question_embeddings";

// MySQL connection for schema extraction
const MYSQL_CONFIG = {
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "kips_erp",
  port: process.env.DB_PORT || 3306,
};

class ReasoningModel {
  constructor() {
    this.mongoClient = null;
    this.mysqlConnection = null;
    this.embedder = null;
    this.conversationMemory = [];
  }

  /**
   * Initialize the reasoning model
   */
  async initialize() {
    try {
      console.log("🚀 Initializing Reasoning Model...");

      // Connect to MongoDB
      this.mongoClient = new MongoClient(MONGODB_URI);
      await this.mongoClient.connect();

      // Connect to MySQL
      this.mysqlConnection = await mysql.createConnection(MYSQL_CONFIG);

      // Initialize Gemini AI client for embeddings and SQL query building
      if (!process.env.GEMINI_API_KEY) {
        throw new Error("GEMINI_API_KEY is required in environment variables");
      }
      this.embedder = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
      console.log("✅ Gemini AI client initialized");

      console.log("✅ Reasoning Model initialized successfully");
    } catch (error) {
      console.error("❌ Failed to initialize Reasoning Model:", error.message);
      throw error;
    }
  }

  /**
   * Main reasoning function that matches user query to predefined questions
   */
  async processQuery(userQuery, conversationHistory = []) {
    try {
      // Add to conversation memory
      this.conversationMemory.push({
        role: "user",
        content: userQuery,
        timestamp: new Date(),
      });

      // First, try to match against predefined DCR questions
      const matchedQuestion = await this.findMatchingQuestion(userQuery);

      let response;

      if (matchedQuestion && matchedQuestion.similarity > 0.7) {
        console.log(
          `🎯 Matched Question ${
            matchedQuestion.questionId
          } (similarity: ${matchedQuestion.similarity.toFixed(3)})`
        );
        response = await this.answerPredefinedQuestion(
          userQuery,
          matchedQuestion
        );
      } else {
        console.log(
          "🔍 No matching predefined question found, using general SQL tool"
        );
        response = await this.useGeneralSQLTool(userQuery);
      }

      // Add response to conversation memory
      this.conversationMemory.push({
        role: "assistant",
        content: response,
        timestamp: new Date(),
      });

      return {
        response,
        matchedQuestion: matchedQuestion?.questionId || null,
        similarity: matchedQuestion?.similarity || 0,
        toolUsed: matchedQuestion ? "predefined_question" : "general_sql",
      };
    } catch (error) {
      console.error("❌ Error processing query:", error.message);
      return {
        response:
          "I apologize, but I encountered an error processing your request. Please try again.",
        matchedQuestion: null,
        similarity: 0,
        toolUsed: "error",
      };
    }
  }

  /**
   * Find matching predefined question using vector similarity
   */
  async findMatchingQuestion(userQuery) {
    try {
      console.log("🔍 Searching for matching predefined question...");

      // Generate embedding for user query
      const queryEmbedding = await this.generateEmbedding(userQuery);

      // Get all predefined questions
      const db = this.mongoClient.db(DB_NAME);
      const collection = db.collection(QUESTION_COLLECTION_NAME);
      const allQuestions = await collection.find({}).toArray();

      if (allQuestions.length === 0) {
        console.log("⚠️ No predefined questions found in database");
        return null;
      }

      // Calculate similarities
      const similarities = allQuestions.map((question) => {
        const similarity = this.cosineSimilarity(
          queryEmbedding,
          question.embedding
        );
        return {
          questionId: question.questionId,
          question: question.question,
          tables: question.tables,
          description: question.description,
          sqlHint: question.sqlHint,
          similarity: similarity,
        };
      });

      // Sort by similarity and return the best match
      similarities.sort((a, b) => b.similarity - a.similarity);
      const bestMatch = similarities[0];

      console.log(
        `🎯 Best match: Question ${
          bestMatch.questionId
        } (similarity: ${bestMatch.similarity.toFixed(3)})`
      );
      console.log(`📝 Question: ${bestMatch.question}`);

      return bestMatch;
    } catch (error) {
      console.error("❌ Failed to find matching question:", error.message);
      return null;
    }
  }

  /**
   * Answer a predefined question using hardcoded knowledge
   */
  async answerPredefinedQuestion(userQuery, matchedQuestion) {
    try {
      console.log(
        `🤖 Answering predefined question ${matchedQuestion.questionId}...`
      );

      // Get table schemas for the required tables
      const tableSchemas = await this.getTableSchemas(matchedQuestion.tables);

      // Use Gemini to generate SQL query based on predefined knowledge
      const sqlQuery = await this.buildSQLQueryForPredefinedQuestion(
        userQuery,
        matchedQuestion,
        tableSchemas
      );

      if (!sqlQuery) {
        return "I couldn't generate a valid SQL query for your request. Please try rephrasing your question.";
      }

      // Execute the SQL query
      const queryResult = await this.executeSQLQuery(sqlQuery);

      // Generate natural language response
      const response = await this.generateSQLResponse(
        userQuery,
        queryResult,
        tableSchemas
      );

      return response;
    } catch (error) {
      console.error("❌ Error answering predefined question:", error.message);
      return `I encountered an error while processing your question: ${error.message}`;
    }
  }

  /**
   * Get table schemas for specified table names
   */
  async getTableSchemas(tableNames) {
    try {
      const db = this.mongoClient.db(DB_NAME);
      const collection = db.collection(TABLE_COLLECTION_NAME);

      const tables = await collection
        .find({
          tableName: { $in: tableNames },
        })
        .toArray();

      return tables.map((table) => ({
        tableName: table.tableName,
        description: table.description,
        columns: table.actualSchema?.columns || [],
        sampleData: table.actualSchema?.sampleData || [],
        rowCount: table.actualSchema?.rowCount || 0,
      }));
    } catch (error) {
      console.error("❌ Failed to get table schemas:", error.message);
      return [];
    }
  }

  /**
   * Build SQL query for predefined question using hardcoded knowledge
   */
  async buildSQLQueryForPredefinedQuestion(
    userQuery,
    matchedQuestion,
    tableSchemas
  ) {
    try {
      console.log("🤖 Building SQL query for predefined question...");

      const model = this.embedder.getGenerativeModel({
        model: "gemini-2.0-flash",
      });

      const prompt = `You are an expert SQL query builder. Generate a MySQL query based on the predefined question knowledge.

User Query: "${userQuery}"

Predefined Question: "${matchedQuestion.question}"
Question Description: "${matchedQuestion.description}"
SQL Hint: "${matchedQuestion.sqlHint}"

Available Tables and Schemas:
${JSON.stringify(tableSchemas, null, 2)}

Database: ${MYSQL_CONFIG.database}

Instructions:
1. Use the predefined knowledge about this question to generate an accurate SQL query
2. Follow the SQL hint provided: "${matchedQuestion.sqlHint}"
3. Use appropriate JOINs if multiple tables are needed
4. Include proper WHERE clauses for filtering
5. Use LIMIT if the result might be large
6. Return ONLY the SQL query - no markdown, no backticks, no explanations, no formatting

Important: Your response must be ONLY the SQL query, nothing else.`;

      const result = await model.generateContent(prompt);
      const response = await result.response;
      let sqlQuery = response.text().trim();

      // Clean the SQL query
      if (sqlQuery.includes("```sql")) {
        sqlQuery = sqlQuery.replace(/```sql\s*/, "").replace(/```\s*$/, "");
      }
      if (sqlQuery.includes("```")) {
        sqlQuery = sqlQuery.replace(/```\s*/, "").replace(/```\s*$/, "");
      }

      sqlQuery = sqlQuery.trim();
      console.log("📝 Generated SQL query for predefined question:", sqlQuery);

      return sqlQuery;
    } catch (error) {
      console.error(
        "❌ Failed to build SQL query for predefined question:",
        error.message
      );
      return null;
    }
  }

  /**
   * Use general SQL tool for non-predefined questions
   */
  async useGeneralSQLTool(userQuery) {
    try {
      console.log("🔍 Using general SQL tool...");

      // Generate embedding for the query
      const queryEmbedding = await this.generateEmbedding(userQuery);

      // Find top 3 most similar tables
      const similarTables = await this.findSimilarTables(queryEmbedding, 3);

      if (similarTables.length === 0) {
        return "I couldn't find any relevant database tables for your query. Please try rephrasing your question.";
      }

      console.log(
        `📊 Found ${similarTables.length} relevant tables:`,
        similarTables
          .map((t) => `${t.tableName} (${t.similarity.toFixed(3)})`)
          .join(", ")
      );

      // Use Gemini to build SQL query
      const sqlQuery = await this.buildSQLQueryWithGemini(
        userQuery,
        similarTables
      );

      if (!sqlQuery) {
        return "I couldn't generate a valid SQL query for your request. Please try rephrasing your question.";
      }

      // Execute the SQL query
      const queryResult = await this.executeSQLQuery(sqlQuery);

      // Generate natural language response
      const response = await this.generateSQLResponse(
        userQuery,
        queryResult,
        similarTables
      );

      return response;
    } catch (error) {
      console.error("❌ General SQL tool error:", error.message);
      return `I encountered an error while processing your database query: ${error.message}`;
    }
  }

  /**
   * Determine the intent of the user query using pure AI analysis
   */
  async determineIntent(userQuery, conversationHistory) {
    try {
      console.log("🤔 Analyzing user intent with AI...");

      // Use Gemini AI to analyze intent
      const model = this.embedder.getGenerativeModel({
        model: "gemini-2.0-flash",
      });

      const prompt = `Analyze the user's query and determine if it requires database access or is a conversational question.

User Query: "${userQuery}"
Conversation History: ${JSON.stringify(conversationHistory.slice(-3))}

You must respond with ONLY a valid JSON object in this exact format (no markdown, no backticks, no extra text):
{
  "type": "sql_query",
  "confidence": 0.9,
  "reasoning": "This query asks for specific data from the database"
}

Rules:
- Use "sql_query" if the query asks for specific data, statistics, lists, or information that would require database queries
- Use "memory_query" if the query is conversational, asks for explanations, or doesn't require specific data retrieval
- Consider the conversation context when making the decision
- Return ONLY the JSON object, no explanations or formatting`;

      const result = await model.generateContent(prompt);
      const response = await result.response;
      const text = response.text();

      // Clean the response text to extract JSON
      let cleanText = text.trim();

      // Remove markdown formatting if present
      if (cleanText.includes("```json")) {
        cleanText = cleanText.replace(/```json\s*/, "").replace(/```\s*$/, "");
      }
      if (cleanText.includes("```")) {
        cleanText = cleanText.replace(/```\s*/, "").replace(/```\s*$/, "");
      }

      // Find JSON object in the response
      const jsonMatch = cleanText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        cleanText = jsonMatch[0];
      }

      console.log("🔍 Raw response:", text);
      console.log("🧹 Cleaned response:", cleanText);

      // Parse the JSON response
      let intentAnalysis;
      try {
        intentAnalysis = JSON.parse(cleanText);
      } catch (parseError) {
        console.error("❌ JSON parsing failed:", parseError.message);
        console.error("❌ Cleaned text that failed to parse:", cleanText);
        // Fallback to SQL query for data-related questions
        return {
          type: "sql_query",
          confidence: 0.7,
          reasoning: "Fallback due to JSON parsing error - assuming data query",
        };
      }

      console.log(
        `🎯 Intent determined: ${intentAnalysis.type} (confidence: ${intentAnalysis.confidence})`
      );
      console.log(`💭 Reasoning: ${intentAnalysis.reasoning}`);
      console.log(`📊 Query: "${userQuery}"`);
      console.log(
        `🔄 Conversation History Length: ${conversationHistory.length}`
      );

      return {
        type: intentAnalysis.type,
        confidence: intentAnalysis.confidence,
        reasoning: intentAnalysis.reasoning,
      };
    } catch (error) {
      console.error("❌ Failed to determine intent:", error.message);
      // Fallback to SQL tool if analysis fails
      return {
        type: "sql_query",
        confidence: 0.5,
        reasoning: "Fallback due to analysis error",
      };
    }
  }

  /**
   * Generate embedding for text using Gemini AI
   */
  async generateEmbedding(text) {
    try {
      // Get the embedding model - use the same model as in generateEmbeddings.js
      const model = this.embedder.getGenerativeModel({
        model: "embedding-001",
      });

      // Generate embedding
      const result = await model.embedContent(text);
      const embedding = result.embedding.values;

      console.log(
        `📊 Generated query embedding with ${embedding.length} dimensions`
      );
      return Array.from(embedding);
    } catch (error) {
      console.error("❌ Failed to generate embedding:", error.message);
      throw error;
    }
  }

  /**
   * Find similar tables using vector similarity (top 3)
   */
  async findSimilarTables(queryEmbedding, limit = 3) {
    try {
      const db = this.mongoClient.db(DB_NAME);
      const collection = db.collection(TABLE_COLLECTION_NAME);

      // Get all tables
      const allTables = await collection.find({}).toArray();
      console.log(`📊 Found ${allTables.length} tables in database`);

      // Filter tables with correct embedding dimensions
      const validTables = allTables.filter((table) => {
        if (!table.embedding || !Array.isArray(table.embedding)) {
          console.warn(`⚠️ Table ${table.tableName} has invalid embedding`);
          return false;
        }
        if (table.embedding.length !== queryEmbedding.length) {
          console.warn(
            `⚠️ Table ${table.tableName} has dimension mismatch: ${table.embedding.length} vs ${queryEmbedding.length}`
          );
          return false;
        }
        return true;
      });

      console.log(
        `📊 Found ${validTables.length} tables with matching embedding dimensions`
      );

      if (validTables.length === 0) {
        console.warn(
          "⚠️ No tables with matching embedding dimensions found. You may need to regenerate embeddings."
        );
        return [];
      }

      // Calculate similarities
      const similarities = validTables.map((table) => {
        const similarity = this.cosineSimilarity(
          queryEmbedding,
          table.embedding
        );
        return {
          tableName: table.tableName,
          description: table.description,
          schema: table.schema,
          actualSchema: table.actualSchema,
          similarity: similarity,
        };
      });

      // Sort by similarity and return top results
      similarities.sort((a, b) => b.similarity - a.similarity);
      return similarities.slice(0, limit);
    } catch (error) {
      console.error("❌ Failed to find similar tables:", error.message);
      return [];
    }
  }

  /**
   * Use SQL tool for database queries
   */
  async useSQLTool(userQuery, intent) {
    try {
      console.log("🔍 Processing SQL query...");

      // Generate embedding for the query
      const queryEmbedding = await this.generateEmbedding(userQuery);

      // Find top 3 most similar tables
      const similarTables = await this.findSimilarTables(queryEmbedding, 3);

      if (similarTables.length === 0) {
        return "I couldn't find any relevant database tables for your query. Please try rephrasing your question.";
      }

      console.log(
        `📊 Found ${similarTables.length} relevant tables:`,
        similarTables
          .map((t) => `${t.tableName} (${t.similarity.toFixed(3)})`)
          .join(", ")
      );

      // Use Gemini 2.0 Flash to build SQL query
      const sqlQuery = await this.buildSQLQueryWithGemini(
        userQuery,
        similarTables
      );

      if (!sqlQuery) {
        return "I couldn't generate a valid SQL query for your request. Please try rephrasing your question.";
      }

      // Execute the SQL query
      const queryResult = await this.executeSQLQuery(sqlQuery);

      // Generate natural language response
      const response = await this.generateSQLResponse(
        userQuery,
        queryResult,
        similarTables
      );

      return response;
    } catch (error) {
      console.error("❌ SQL tool error:", error.message);
      return `I encountered an error while processing your database query: ${error.message}`;
    }
  }

  /**
   * Build SQL query using Gemini 2.0 Flash
   */
  async buildSQLQueryWithGemini(userQuery, similarTables) {
    try {
      console.log("🤖 Building SQL query with Gemini 2.0 Flash...");

      // Prepare table schemas for Gemini (with full schema information for SQL generation)
      const tableSchemas = similarTables.map((table) => ({
        tableName: table.tableName,
        description: table.description,
        columns: table.actualSchema?.columns || [],
        sampleData: table.actualSchema?.sampleData || [],
        rowCount: table.actualSchema?.rowCount || 0,
      }));

      const prompt = `You are an expert SQL query builder. Generate a MySQL query based on the user's request.

User Query: "${userQuery}"

Available Tables and Schemas:
${JSON.stringify(tableSchemas, null, 2)}

Database: ${MYSQL_CONFIG.database}

Instructions:
1. Generate a valid MySQL query that answers the user's question
2. Use appropriate JOINs if multiple tables are needed
3. Include proper WHERE clauses for filtering
4. Use LIMIT if the result might be large
5. Return ONLY the SQL query - no markdown, no backticks, no explanations, no formatting

Important: Your response must be ONLY the SQL query, nothing else.`;

      const model = this.embedder.getGenerativeModel({
        model: "gemini-2.0-flash",
      });

      const result = await model.generateContent(prompt);
      const response = await result.response;
      let sqlQuery = response.text().trim();

      // Clean the SQL query to remove any markdown formatting
      if (sqlQuery.includes("```sql")) {
        sqlQuery = sqlQuery.replace(/```sql\s*/, "").replace(/```\s*$/, "");
      }
      if (sqlQuery.includes("```")) {
        sqlQuery = sqlQuery.replace(/```\s*/, "").replace(/```\s*$/, "");
      }

      // Remove any leading/trailing whitespace and newlines
      sqlQuery = sqlQuery.trim();

      console.log("📝 Generated SQL query:", sqlQuery);

      return sqlQuery;
    } catch (error) {
      console.error("❌ Failed to build SQL query with Gemini:", error.message);
      return null;
    }
  }

  /**
   * Execute SQL query
   */
  async executeSQLQuery(sqlQuery) {
    try {
      console.log("⚡ Executing SQL query...");
      const [rows] = await this.mysqlConnection.execute(sqlQuery);
      console.log(
        `✅ Query executed successfully, returned ${rows.length} rows`
      );
      return rows;
    } catch (error) {
      console.error("❌ SQL execution error:", error.message);
      throw error;
    }
  }

  /**
   * Generate natural language response for SQL results
   */
  async generateSQLResponse(userQuery, queryResult, similarTables) {
    try {
      console.log("💬 Generating natural language response...");

      const model = this.embedder.getGenerativeModel({
        model: "gemini-2.0-flash",
      });

      const prompt = `Generate a natural language response based on the SQL query results.

User Query: "${userQuery}"

Query Results: ${JSON.stringify(queryResult.slice(0, 10))} ${
        queryResult.length > 10
          ? `... and ${queryResult.length - 10} more rows`
          : ""
      }

Tables Used: ${similarTables.map((t) => t.tableName).join(", ")}

Instructions:
1. Provide a clear, conversational response
2. Include relevant data from the results
3. If there are many results, mention the count
4. If no results, explain why
5. Keep the response concise but informative

Response:`;

      const result = await model.generateContent(prompt);
      const response = await result.response;
      return response.text();
    } catch (error) {
      console.error("❌ Failed to generate response:", error.message);
      return `I found ${
        queryResult.length
      } results for your query. Here's the data: ${JSON.stringify(
        queryResult.slice(0, 5)
      )}`;
    }
  }

  /**
   * Use memory tool for conversational responses
   */
  async useMemoryTool(userQuery, conversationHistory) {
    try {
      console.log("🧠 Processing conversational query...");

      const model = this.embedder.getGenerativeModel({
        model: "gemini-2.0-flash",
      });

      const prompt = `You are a helpful assistant for a database management system. Respond to the user's conversational query.

User Query: "${userQuery}"

Conversation History: ${JSON.stringify(conversationHistory.slice(-5))}

Instructions:
1. Provide a helpful, conversational response
2. If the user asks about database features, explain them clearly
3. If they need help with queries, provide guidance
4. Be friendly and professional
5. If you don't know something, say so

Response:`;

      const result = await model.generateContent(prompt);
      const response = await result.response;
      return response.text();
    } catch (error) {
      console.error("❌ Memory tool error:", error.message);
      return "I apologize, but I'm having trouble processing your request right now.";
    }
  }

  /**
   * Calculate cosine similarity between two vectors
   */
  cosineSimilarity(vecA, vecB) {
    if (vecA.length !== vecB.length) {
      throw new Error("Vectors must have the same length");
    }

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < vecA.length; i++) {
      dotProduct += vecA[i] * vecB[i];
      normA += vecA[i] * vecA[i];
      normB += vecB[i] * vecB[i];
    }

    normA = Math.sqrt(normA);
    normB = Math.sqrt(normB);

    if (normA === 0 || normB === 0) {
      return 0;
    }

    return dotProduct / (normA * normB);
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
      if (this.mongoClient) {
        await this.mongoClient.close();
        console.log("🔌 MongoDB connection closed");
      }
      if (this.mysqlConnection) {
        await this.mysqlConnection.end();
        console.log("🔌 MySQL connection closed");
      }
    } catch (error) {
      console.error("❌ Error closing connections:", error.message);
    }
  }
}

export default ReasoningModel;

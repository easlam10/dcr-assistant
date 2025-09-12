/**
 * SQL Query Generator using GPT-4o
 * Generates SQL queries based on matched questions and table data
 */

import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";
import mysql from "mysql2/promise";
import dotenv from "dotenv";

dotenv.config();

const MYSQL_CONFIG = {
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "kips_erp",
  port: process.env.DB_PORT || 3306,
};

class SQLQueryGenerator {
  constructor(aiModel = "claude-sonnet-4-20250514") {
    this.openaiClient = null;
    this.claudeClient = null;
    this.aiModel = aiModel; // "gpt-4o" or "claude-sonnet-4-20250514"
    this.mysqlConnection = null;
  }

  /**
   * Initialize the SQL query generator
   */
  async initialize() {
    try {
      console.log("🚀 Initializing SQL Query Generator...");

      // Initialize AI clients based on selected model
      if (this.aiModel === "gpt-4o") {
        if (!process.env.GPT_API_KEY) {
          throw new Error("GPT_API_KEY is required for GPT-4o model");
        }
        this.openaiClient = new OpenAI({
          apiKey: process.env.GPT_API_KEY,
        });
        console.log("✅ OpenAI client initialized for GPT-4o");
      } else if (this.aiModel === "claude-sonnet-4-20250514") {
        if (!process.env.CLAUDE_API_KEY) {
          throw new Error("CLAUDE_API_KEY is required for Claude model");
        }
        this.claudeClient = new Anthropic({
          apiKey: process.env.CLAUDE_API_KEY,
        });
        console.log("✅ Claude client initialized for Claude Sonnet 4");
      } else {
        throw new Error(
          `Unsupported AI model: ${this.aiModel}. Supported models: gpt-4o, claude-sonnet-4-20250514`
        );
      }

      // Connect to MySQL
      this.mysqlConnection = await mysql.createConnection(MYSQL_CONFIG);

      console.log("✅ SQL Query Generator initialized successfully");
    } catch (error) {
      console.error(
        "❌ Failed to initialize SQL Query Generator:",
        error.message
      );
      throw error;
    }
  }

  /**
   * Generate SQL query based on matched question and table data
   */
  async generateSQLQuery(userQuery, matchedQuestion, tableData) {
    try {
      console.log("🤖 Generating SQL query with GPT-4o...");

      const prompt = `You are an expert SQL query builder for an educational institution's database system.

## USER QUERY:
"${userQuery}"

## MATCHED QUESTION DETAILS:
- Question ID: ${matchedQuestion.question_id}
- Original Question: ${matchedQuestion.question}
- Description: ${matchedQuestion.description}
- SQL Hint: ${matchedQuestion.sql_hint}
- Confidence: ${matchedQuestion.confidence}%

## AVAILABLE TABLE DATA:
${JSON.stringify(tableData, null, 2)}

## DATABASE INFORMATION:
- Database: ${MYSQL_CONFIG.database}
- Type: MySQL

## INSTRUCTIONS:
1. Use the matched question details and SQL hint to understand the intent
2. Analyze the available table data to understand table structures and relationships
3. Generate a valid MySQL query that answers the user's question
4. Use appropriate JOINs based on table relationships
5. Include proper WHERE clauses for filtering with actual values, not parameters
6. Use LIMIT if the result might be large (suggest 100 for large datasets)
7. Follow the SQL hint provided: "${matchedQuestion.sql_hint}"
8. Return ONLY the SQL query - no markdown, no backticks, no explanations

## IMPORTANT:
- Your response must be ONLY the SQL query, nothing else
- Use proper MySQL syntax
- Consider table relationships for JOINs
- Include appropriate filtering based on the question context
- Use actual values in WHERE clauses, NOT parameter placeholders (?)

SQL Query:`;

      // Use the selected AI model
      let response;
      if (this.aiModel === "gpt-4o") {
        response = await this.getOpenAIResponse(prompt);
      } else if (this.aiModel === "claude-sonnet-4-20250514") {
        response = await this.getClaudeResponse(prompt);
      } else {
        throw new Error(`Unsupported AI model: ${this.aiModel}`);
      }

      // Log AI response format for SQL generation
      console.log("🤖 AI Response Format for SQL Generation:");
      console.log("Raw response:", response);

      // Clean the SQL query
      let sqlQuery = response.trim();

      if (sqlQuery.includes("```sql")) {
        sqlQuery = sqlQuery.replace(/```sql\s*/, "").replace(/```\s*$/, "");
      }
      if (sqlQuery.includes("```")) {
        sqlQuery = sqlQuery.replace(/```\s*/, "").replace(/```\s*$/, "");
      }

      sqlQuery = sqlQuery.trim();
      console.log("📝 Generated SQL query:", sqlQuery);

      return sqlQuery;
    } catch (error) {
      console.error("❌ Error generating SQL query:", error.message);
      throw error;
    }
  }

  /**
   * Execute SQL query
   */
  async executeSQLQuery(sqlQuery) {
    try {
      console.log("⚡ Executing SQL query...");

      // Replace parameter placeholders with actual values or remove them
      let processedQuery = sqlQuery;

      // Replace common parameter patterns with default values or remove them
      processedQuery = processedQuery.replace(/\?/g, "NULL");
      processedQuery = processedQuery.replace(/WHERE\s+\w+\s*=\s*NULL/g, "");
      processedQuery = processedQuery.replace(/AND\s+\w+\s*=\s*NULL/g, "");
      processedQuery = processedQuery.replace(/OR\s+\w+\s*=\s*NULL/g, "");

      // Clean up any double spaces or trailing commas
      processedQuery = processedQuery.replace(/\s+/g, " ").trim();

      console.log("📝 Processed SQL query:", processedQuery);

      const [rows] = await this.mysqlConnection.execute(processedQuery);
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
   * Generate natural language response from query results
   */
  async generateNaturalResponse(
    userQuery,
    queryResult,
    matchedQuestion,
    tableData
  ) {
    try {
      console.log("💬 Generating natural language response...");

      const prompt = `Generate a natural language response based on the SQL query results.

## USER QUERY:
"${userQuery}"

## MATCHED QUESTION:
- Question: ${matchedQuestion.question}
- Description: ${matchedQuestion.description}
- Confidence: ${matchedQuestion.confidence}%

## QUERY RESULTS:
${JSON.stringify(queryResult.slice(0, 10))} ${
        queryResult.length > 10
          ? `... and ${queryResult.length - 10} more rows`
          : ""
      }

## TABLES USED:
${tableData.map((t) => t.tableName).join(", ")}

## INSTRUCTIONS:
1. Provide a clear, conversational response that directly answers the user's question
2. Include relevant data from the results in a meaningful way
3. If there are many results, mention the count and provide a summary
4. If no results, explain why and suggest alternatives
5. Keep the response concise but informative
6. Use the table names and data contextually
7. Make the response sound natural and helpful

## RESPONSE:`;

      // Use the selected AI model
      let response;
      if (this.aiModel === "gpt-4o") {
        response = await this.getOpenAIResponse(prompt);
      } else if (this.aiModel === "claude-sonnet-4-20250514") {
        response = await this.getClaudeResponse(prompt);
      } else {
        throw new Error(`Unsupported AI model: ${this.aiModel}`);
      }

      // Log AI response format for natural language generation
      console.log("🤖 AI Response Format for Natural Language Generation:");
      console.log("Raw response:", response);

      return response.trim();
    } catch (error) {
      console.error("❌ Error generating natural response:", error.message);
      return `I found ${
        queryResult.length
      } results for your query. Here's the data: ${JSON.stringify(
        queryResult.slice(0, 5)
      )}`;
    }
  }

  /**
   * Get response from OpenAI
   */
  async getOpenAIResponse(prompt) {
    const completion = await this.openaiClient.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content:
            "You are an expert SQL query builder and natural language response generator. Always provide accurate, helpful responses.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0.1,
      max_tokens: 2000,
    });

    return completion.choices[0].message.content;
  }

  /**
   * Get response from Claude (fallback)
   */
  async getClaudeResponse(prompt) {
    const message = await this.claudeClient.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 2000,
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
    });

    return message.content[0].text;
  }

  /**
   * Close connections
   */
  async close() {
    try {
      if (this.mysqlConnection) {
        await this.mysqlConnection.end();
        console.log("🔌 MySQL connection closed");
      }
    } catch (error) {
      console.error("❌ Error closing connections:", error.message);
    }
  }
}

export default SQLQueryGenerator;

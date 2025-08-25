import { query } from "./db.js";
import fs from "fs";
import path from "path";
import { conversationState } from "./conversationState.js";
import { conversationManager } from "./conversationManager.js";
import { MongoClient } from 'mongodb';

// Initialize the MongoDB client with proper SSL configuration for Atlas
const mongoClient = new MongoClient(process.env.MONGODB_URI || 'mongodb://localhost:27017/dcr-assistant', {
  ssl: true,
  tls: true,
  tlsAllowInvalidCertificates: false,
  tlsAllowInvalidHostnames: false,
  retryWrites: true,
  w: 'majority'
});
let mongoDb = null;

// Connect to MongoDB
async function connectToMongo() {
  if (!mongoDb) {
    try {
      await mongoClient.connect();
      // Extract database name from the connection string
      const dbName = process.env.MONGODB_URI?.split('/').pop()?.split('?')[0] || 'dcr-assistant';
      mongoDb = mongoClient.db(dbName);
      console.log('✅ Connected to MongoDB Atlas');
      return mongoDb;
    } catch (error) {
      console.error('❌ MongoDB connection error:', error);
      return null;
    }
  }
  return mongoDb;
}

// Function to save chat to MongoDB
export async function saveChatToMongo(chatData) {
  try {
    const db = await connectToMongo();
    if (!db) return false;
    
    const chatsCollection = db.collection('chats');
    const result = await chatsCollection.insertOne({
      ...chatData,
      timestamp: new Date()
    });
    
    console.log(`✅ Chat saved to MongoDB with id: ${result.insertedId}`);
    return true;
  } catch (error) {
    console.error('❌ Error saving chat to MongoDB:', error);
    return false;
  }
}

// Function to fetch chat history from MongoDB
export async function getChatHistory(limit = 10) {
  try {
    const db = await connectToMongo();
    if (!db) return [];
    
    const chatsCollection = db.collection('chats');
    const chats = await chatsCollection
      .find({})
      .sort({ timestamp: -1 })
      .limit(limit)
      .toArray();
    
    console.log(`✅ Retrieved ${chats.length} chats from MongoDB`);
    return chats;
  } catch (error) {
    console.error('❌ Error fetching chats from MongoDB:', error);
    return [];
  }
}

// Ensure the generated SQL adheres to MySQL 8.0 conventions
function enforceMySQLConventions(sql) {
  try {
    let normalized = sql;

    // Replace non-MySQL casts or ambiguous types
    normalized = normalized.replace(/\bAS\s+REAL\b/gi, "AS DECIMAL(10,2)");
    normalized = normalized.replace(/\b::\s*\w+\b/gi, ""); // remove PG-style casts col::type

    // Common cross-dialect operators/functions
    normalized = normalized.replace(/\bILIKE\b/gi, "LIKE");
    normalized = normalized.replace(/\bNVARCHAR\b/gi, "VARCHAR");
    normalized = normalized.replace(/\bGETDATE\(\)/gi, "NOW()");
    normalized = normalized.replace(
      /\bCURRENT_TIMESTAMP\(\)/gi,
      "CURRENT_TIMESTAMP"
    );

    // Remove SQL Server style bracket identifiers [col] -> col
    normalized = normalized.replace(/\[([^\]]+)\]/g, "$1");

    // Replace string concat operator || with CONCAT()
    // naive pass: a || b -> CONCAT(a, b) (best-effort, avoid heavy parsing)
    if (normalized.includes("||")) {
      normalized = normalized.replace(
        /([\w)\]\"]+)\s*\|\|\s*([\w(\[\"]+)/g,
        "CONCAT($1, $2)"
      );
    }

    return normalized;
  } catch (e) {
    return sql;
  }
}

// Strip Markdown code fences and stray backticks from AI outputs
function stripCodeFences(text) {
  try {
    let s = text;
    // remove opening triple backticks with optional language tag (any letters), case-insensitive
    s = s.replace(/```[a-zA-Z]*\s*/g, "");
    // remove closing triple backticks
    s = s.replace(/```/g, "");
    // remove stray leading/trailing single backticks
    s = s.replace(/^`+|`+$/g, "");
    return s.trim();
  } catch (_) {
    return text;
  }
}

// Clean SQL query by removing any prompt instructions or extra text
function cleanSQLQuery(text) {
  try {
    let cleaned = text;

    // Remove common prompt artifacts
    cleaned = cleaned.replace(/RESPONSE FORMAT:.*$/gis, "");
    cleaned = cleaned.replace(/QUERY:\s*$/gis, "");
    cleaned = cleaned.replace(/NO_QUERY:\s*$/gis, "");
    cleaned = cleaned.replace(/INSTRUCTIONS:.*$/gis, "");
    cleaned = cleaned.replace(/MYSQL_DIALECT_REQUIREMENTS:.*$/gis, "");
    cleaned = cleaned.replace(/JOIN_AND_RELATIONSHIP_GUIDELINES:.*$/gis, "");
    cleaned = cleaned.replace(/SQL_SYNTAX_ORDER:.*$/gis, "");
    cleaned = cleaned.replace(/QUERY_GUIDELINES:.*$/gis, "");
    cleaned = cleaned.replace(/EXAMPLES:.*$/gis, "");

    // Remove any text after the first semicolon that looks like instructions
    const parts = cleaned.split(";");
    if (parts.length > 1) {
      const sqlPart = parts[0];
      const remaining = parts.slice(1).join(";");
      if (
        remaining.toLowerCase().includes("format") ||
        remaining.toLowerCase().includes("instruction") ||
        remaining.toLowerCase().includes("query:") ||
        remaining.toLowerCase().includes("response")
      ) {
        cleaned = sqlPart;
      }
    }

    return cleaned.trim();
  } catch (_) {
    return text;
  }
}

// Simple SQL validation - just check for basic syntax
function validateSQL(sql) {
  try {
    // Ensure we have at least a SELECT and FROM somewhere
    if (!/\bSELECT\b/i.test(sql) || !/\bFROM\b/i.test(sql)) {
      console.log("⚠️ Warning: Missing SELECT or FROM clause");
      return false;
    }

    // Split by UNION/UNION ALL to validate each SELECT independently
    const segments = sql
      .split(/\bUNION\s+ALL\b|\bUNION\b/i)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const seg of segments) {
      if (!/\bSELECT\b/i.test(seg) || !/\bFROM\b/i.test(seg)) {
        console.log("⚠️ Warning: Segment missing SELECT or FROM:", seg);
        return false;
      }
      const whereCount = (seg.match(/\bWHERE\b/gi) || []).length;
      if (whereCount > 1) {
        console.log(
          "⚠️ Warning: Multiple WHERE clauses in one SELECT segment:",
          seg
        );
        return false;
      }
    }

    return true;
  } catch (_) {
    return false;
  }
}

// Function to read SQL file content
export function readSQLFile(filePath) {
  try {
    console.log(`📁 Reading SQL file: ${filePath}`);
    const fullPath = path.join(process.cwd(), filePath);
    console.log(`📍 Full path: ${fullPath}`);

    const content = fs.readFileSync(fullPath, "utf8");
    console.log(
      `✅ SQL file read successfully. Size: ${content.length} characters`
    );
    console.log(`📊 First 200 characters: ${content.substring(0, 200)}...`);

    return content;
  } catch (error) {
    console.error("❌ Error reading SQL file:", error);
    return null;
  }
}

// Enhanced function to generate SQL query with context awareness
export async function generateSQLQuery(
  userQuestion,
  sqlFileContent,
  context = null
) {
  try {
    console.log(
      "🤖 Step 1: Generating context-aware SQL query using OpenAI..."
    );
    console.log(`📝 User question: "${userQuestion}"`);
    console.log(
      `📋 SQL file content length: ${sqlFileContent.length} characters`
    );
    console.log(`🧠 Context available: ${context ? "Yes" : "No"}`);

    // Build context-aware prompt
    let prompt = `You are an intelligent SQL expert assistant with access to a KIPS ERP system database. 

IMPORTANT: You have access to conversation context and should use it to understand what the user is asking about.

Database Structure (Complete SQL File):
${sqlFileContent}

Current User Question: ${userQuestion}`;

    // Add conversation context if available
    if (
      context &&
      context.recentMessages &&
      context.recentMessages.length > 0
    ) {
      prompt += `\n\nCONVERSATION CONTEXT (Recent messages):
${context.recentMessages
  .map((msg) => `${msg.role}: ${msg.content}`)
  .join("\n")}`;
    }

    if (context && context.lastQuery) {
      prompt += `\n\nLAST EXECUTED QUERY: ${context.lastQuery}
LAST QUERY PURPOSE: ${context.lastQueryPurpose || "Not specified"}`;
    }

    if (
      context &&
      context.entities &&
      Object.keys(context.entities).length > 0
    ) {
      prompt += `\n\nENTITIES DISCUSSED IN CONVERSATION:
${Object.entries(context.entities)
  .map(([type, entities]) => `${type}: ${entities.join(", ")}`)
  .join("\n")}`;
    }

    prompt += `\n\nMYSQL_DIALECT_REQUIREMENTS:
- Use MySQL 5.7+ / MariaDB 10.2+ compatible syntax (InnoDB engine detected).
- Do NOT use non-MySQL constructs (e.g., TOP, ILIKE, NVARCHAR, SELECT INTO, WITH TIES, bracketed identifiers [col], PostgreSQL casts like ::type, or CAST(... AS REAL)).
- Use LIMIT for pagination, CONCAT() for string concatenation, IFNULL/COALESCE for null handling, NOW()/CURDATE()/CURRENT_DATE for dates.
- For numeric casting, use DECIMAL(p,s) or DOUBLE; never use REAL. To avoid integer division use * 1.0 or explicit CAST(... AS DECIMAL(10,2)).
- Return a single valid MySQL query.`;

    // Simple, clear guidelines
    prompt += `\n\nQUERY_GUIDELINES:
- Write ONLY the SQL query, no explanations or extra text
- Exactly ONE WHERE per SELECT; combine conditions using AND/OR
- JOINs must come immediately after FROM, then WHERE, then GROUP BY/ORDER BY/LIMIT
- Test your query mentally before responding`;

    // Few-shot examples to anchor clause order and patterns
    prompt += `\n\nEXAMPLES:
-- Count faculty at Jail Road Boys (JOIN pattern)
SELECT COUNT(*) AS faculty_count
FROM tbl_staff s
JOIN tbl_campuses c ON s.s_camp_id = c.camp_no
WHERE s.s_category_id = 2 AND c.camp_title = 'Jail Road Boys';

-- Attendance rate for a date (LEFT JOIN and single WHERE)
SELECT ROUND((COUNT(DISTINCT a.att_sta_id) * 100.0) / COUNT(DISTINCT s.s_no), 2) AS attendance_rate
FROM tbl_staff s
LEFT JOIN tbl_attendance_staff a ON s.s_no = a.att_sta_id AND DATE(a.att_sta_dt_in) = CURDATE()
WHERE s.s_category_id = 2 AND s.s_status = 1;

-- Enrollment: today vs session (UNION ALL, one WHERE per SELECT)
SELECT COUNT(*) AS today_enrollments
FROM tbl_applicants
WHERE DATE(a_doa) = CURDATE()
UNION ALL
SELECT COUNT(*) AS session_2025_enrollments
FROM tbl_applicants
WHERE a_session_id = 2025;`;

    prompt += `\n\nRESPONSE FORMAT: Respond with exactly this format (no markdown, no code blocks):
QUERY: [your SQL query here]

If the question cannot be answered with the available data, respond with exactly:
NO_QUERY: [explanation]

Do not use markdown formatting, code blocks, or any other formatting. Just plain text with the exact format specified above.`;

    console.log("📤 Sending context-aware prompt to OpenAI...");
    console.log(`📏 Prompt length: ${prompt.length} characters`);

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.GPT_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4-turbo-preview",
        messages: [
          {
            role: "system",
            content: "You are an expert SQL assistant specialized in MySQL database queries."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.1
      }),
    });

    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(`OpenAI API error: ${data.error?.message || 'Unknown error'}`);
    }
    
    const responseText = data.choices[0].message.content.trim();

    console.log("📥 Received response from OpenAI:");
    console.log(`📄 Response: ${responseText}`);

    if (responseText.startsWith("QUERY:")) {
      const sqlQueryRaw = responseText.replace("QUERY:", "").trim();
      const sqlQuery = cleanSQLQuery(stripCodeFences(sqlQueryRaw));
      const mysqlQuery = enforceMySQLConventions(sqlQuery);

      // Warn-only validation
      if (!validateSQL(mysqlQuery)) {
        console.warn(
          "⚠️ Generated SQL failed validation (warn-only):",
          mysqlQuery
        );
      }

      console.log("✅ Context-aware SQL query generated successfully!");
      if (mysqlQuery !== sqlQueryRaw) {
        console.log(
          "ℹ️ Normalized SQL for MySQL dialect and stripped code fences"
        );
      }
      console.log(`🔍 Generated SQL: ${mysqlQuery}`);
      return {
        success: true,
        query: mysqlQuery,
      };
    } else if (responseText.startsWith("NO_QUERY:")) {
      const reason = responseText.replace("NO_QUERY:", "").trim();
      console.log("❌ Could not generate SQL query:");
      console.log(`🚫 Reason: ${reason}`);
      return {
        success: false,
        reason: reason,
      };
    } else {
      // Handle markdown formatting and other response formats
      console.log(
        "🔍 Response doesn't start with QUERY:, checking for other formats..."
      );

      // Check if response contains QUERY: anywhere in the text
      if (responseText.includes("QUERY:")) {
        // Extract everything after QUERY: and clean it up
        let sqlQuery = responseText.split("QUERY:")[1].trim();

        // Remove markdown code fences robustly
        sqlQuery = stripCodeFences(sqlQuery);

        // Clean any prompt instructions
        sqlQuery = cleanSQLQuery(sqlQuery);

        // Clean up any extra whitespace
        sqlQuery = sqlQuery.trim();

        const mysqlQuery = enforceMySQLConventions(sqlQuery);

        // Warn-only validation
        if (!validateSQL(mysqlQuery)) {
          console.warn(
            "⚠️ Generated SQL failed validation (warn-only):",
            mysqlQuery
          );
        }

        console.log("✅ SQL query extracted from formatted response!");
        if (mysqlQuery !== sqlQuery) {
          console.log(
            "ℹ️ Normalized SQL for MySQL dialect and stripped code fences"
          );
        }
        console.log(`🔍 Generated SQL: ${mysqlQuery}`);
        return {
          success: true,
          query: mysqlQuery,
        };
      }

      console.log("❌ Unexpected response format from OpenAI:");
      console.log(`🚫 Response: ${responseText}`);
      return {
        success: false,
        reason:
          "Unable to generate a valid SQL query - unexpected response format",
      };
    }
  } catch (error) {
    console.error("❌ Error generating SQL query:", error);
    return {
      success: false,
      reason: `Error occurred while generating SQL query: ${error.message}`,
    };
  }
}

// Function to execute SQL query and get results
export async function executeSQLQuery(sqlQuery) {
  try {
    console.log("🗄️ Step 2: Executing SQL query against database...");
    console.log(`🔍 Executing: ${sqlQuery}`);

    const results = await query(sqlQuery);

    console.log("✅ SQL query executed successfully!");
    console.log(`📊 Results: ${results.length} rows returned`);
    console.log("📋 First few results:", results.slice(0, 3));

    return {
      success: true,
      results: results,
      rowCount: results.length,
    };
  } catch (error) {
    console.error("❌ Error executing SQL query:", error);
    console.error(`🚫 SQL that failed: ${sqlQuery}`);
    return {
      success: false,
      reason: `Database error: ${error.message}`,
    };
  }
}

// Enhanced function to generate natural language response with context
export async function generateNaturalLanguageResponse(
  userQuestion,
  sqlQuery,
  queryResults,
  context = null
) {
  try {
    console.log(
      "🤖 Step 3: Generating context-aware natural language response..."
    );
    console.log(`📝 User question: "${userQuestion}"`);
    console.log(`🔍 SQL executed: ${sqlQuery}`);
    console.log(`📊 Data returned: ${queryResults.rowCount} rows`);

    let prompt = `You are a helpful, intelligent database assistant. The user asked: "${userQuestion}"

I executed the following SQL query to answer their question:
${sqlQuery}

The query returned ${queryResults.rowCount} rows of data. Here are the results:
${JSON.stringify(queryResults.results, null, 2)}`;

    // Add conversation context for more natural responses
    if (
      context &&
      context.recentMessages &&
      context.recentMessages.length > 0
    ) {
      prompt += `\n\nCONVERSATION CONTEXT:
This is part of an ongoing conversation. Recent messages:
${context.recentMessages
  .slice(-3)
  .map((msg) => `${msg.role}: ${msg.content}`)
  .join("\n")}`;
    }

    prompt += `\n\nPlease provide a natural language response that:
1. Directly answers the user's question
2. Summarizes the key findings from the data
3. Provides insights or patterns if the data shows any
4. Is conversational and helpful
5. If there are many results, focus on the most important ones or provide a summary
6. Uses the conversation context to make the response more natural and connected

Keep your response clear, informative, and conversational.`;

    console.log(
      "📤 Sending results to OpenAI for context-aware natural language response..."
    );
    console.log(`📏 Prompt length: ${prompt.length} characters`);

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.GPT_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4-turbo-preview",
        messages: [
          {
            role: "system",
            content: "You are a helpful database assistant that explains query results in natural language."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.7
      }),
    });

    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(`OpenAI API error: ${data.error?.message || 'Unknown error'}`);
    }
    
    const naturalLanguageResponse = data.choices[0].message.content;

    console.log(
      "✅ Context-aware natural language response generated successfully!"
    );
    console.log(
      `📄 Response length: ${naturalLanguageResponse.length} characters`
    );
    console.log(
      `📋 Response preview: ${naturalLanguageResponse.substring(0, 200)}...`
    );

    return naturalLanguageResponse;
  } catch (error) {
    console.error("❌ Error generating natural language response:", error);
    const fallbackResponse = `I found the data you requested, but I encountered an error while formatting the response. Here's what the query returned: ${queryResults.rowCount} rows of data.`;
    console.log("🔄 Using fallback response due to error");
    return fallbackResponse;
  }
}

// Function to analyze if we can answer from context without new query
export async function analyzeContextualQuestion(userQuestion, context) {
  try {
    console.log("🧠 Analyzing if question can be answered from context...");

    if (!context || !context.lastQueryResults) {
      console.log("❌ No context available, need new query");
      return { canAnswerFromContext: false };
    }

    const prompt = `You are analyzing a user question to determine if it can be answered from existing data.

USER QUESTION: "${userQuestion}"

AVAILABLE DATA FROM PREVIOUS QUERY:
- Query purpose: ${context.lastQueryPurpose || "Not specified"}
- Results: ${context.lastQueryResults.rowCount} rows
- Sample data: ${JSON.stringify(
      context.lastQueryResults.results.slice(0, 3),
      null,
      2
    )}

CONVERSATION CONTEXT:
${
  context.recentMessages
    ? context.recentMessages
        .slice(-3)
        .map((msg) => `${msg.role}: ${msg.content}`)
        .join("\n")
    : "No recent messages"
}

ANALYSIS INSTRUCTIONS:
Determine if the user's question can be answered using the existing data from the previous query, or if a new database query is needed.

RESPONSE FORMAT:
CONTEXT_ANSWER: [yes/no]
REASONING: [explanation of why it can or cannot be answered from context]
SUGGESTED_ACTION: [what to do - use existing data or generate new query]`;

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.GPT_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4-turbo-preview",
        messages: [
          {
            role: "system",
            content: "You analyze if a user question can be answered with existing data."
          },
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.1
      }),
    });

    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(`OpenAI API error: ${data.error?.message || 'Unknown error'}`);
    }
    
    const responseText = data.choices[0].message.content.trim();

    console.log("📥 Context analysis response:", responseText);

    if (responseText.includes("CONTEXT_ANSWER: yes")) {
      console.log("✅ Question can be answered from context");
      return { canAnswerFromContext: true, reasoning: responseText };
    } else {
      console.log("❌ Question requires new database query");
      return { canAnswerFromContext: false, reasoning: responseText };
    }
  } catch (error) {
    console.error("❌ Error analyzing contextual question:", error);
    return { canAnswerFromContext: false, reasoning: "Error in analysis" };
  }
}

// Main function that handles the complete intelligent workflow
export async function generateResponse(
  userMessage,
  databaseContext = [],
  sqlFilePath = null,
  mode = "execute",
  sessionId = null
) {
  try {
    console.log("🚀 Starting Intelligent DCR Assistant workflow...");
    console.log(`💬 User message: "${userMessage}"`);
    console.log(`🔧 Mode: ${mode}`);
    console.log(`🆔 Session ID: ${sessionId || "Not provided"}`);

    // Initialize or switch to session if provided
    if (sessionId) {
      conversationManager.switchSession(sessionId);
    } else if (!conversationManager.getActiveSession()) {
      conversationManager.createSession();
    }

    // Add user message to conversation state
    conversationState.addMessage("user", userMessage);

    // Extract entities from user message
    const entities = conversationState.extractEntities(userMessage);
    entities.forEach((entity) => {
      conversationState.trackEntity("concept", entity);
    });

    // Get conversation context
    const context = conversationState.getContextForPrompt();
    console.log("🧠 Conversation context:", context);

    // Check if we can answer from context without new query
    const contextAnalysis = await analyzeContextualQuestion(
      userMessage,
      context
    );

    if (contextAnalysis.canAnswerFromContext) {
      console.log("✅ Answering from context without new database query");

      // Generate response using existing data
      const contextualResponse = await generateNaturalLanguageResponse(
        userMessage,
        context.lastQuery,
        context.lastQueryResults,
        context
      );

      // Add assistant response to conversation state
      conversationState.addMessage("assistant", contextualResponse);

      // Update conversation manager session
      const metadata = {
        contextUsed: true,
        lastQueryPurpose: context.lastQueryPurpose,
        rowCount: context.lastQueryResults.rowCount,
      };
      
      conversationManager.updateSession(userMessage, contextualResponse, metadata);
      
      // Save to MongoDB
      await saveChatToMongo({
        conversationId: sessionId || conversationManager.activeSessionId,
        message: userMessage,
        response: contextualResponse,
        metadata
      });

      return contextualResponse;
    }

    // Default to using the "Selected for DCR.sql" file
    const defaultSqlFile = sqlFilePath || "Selected for DCR.sql";
    console.log(`📁 Using SQL file: ${defaultSqlFile}`);

    // Read the SQL file content
    console.log("📖 Reading SQL file content...");
    const sqlContent = readSQLFile(defaultSqlFile);
    if (!sqlContent) {
      console.error("❌ Failed to read SQL file");
      const errorResponse =
        "Error: Could not read the SQL file. Please check the file path.";
      conversationState.addMessage("assistant", errorResponse);
      conversationManager.updateSession(userMessage, errorResponse, {
        error: true,
      });
      return errorResponse;
    }

    // Step 1: Generate context-aware SQL query
    console.log("🔄 Step 1: Generating context-aware SQL query...");
    const sqlGenerationResult = await generateSQLQuery(
      userMessage,
      sqlContent,
      context
    );

    if (!sqlGenerationResult.success) {
      console.log("❌ SQL generation failed, returning error to user");
      const errorResponse = `I couldn't generate a SQL query for your question: ${sqlGenerationResult.reason}`;
      conversationState.addMessage("assistant", errorResponse);
      conversationManager.updateSession(userMessage, errorResponse, {
        error: true,
      });
      return errorResponse;
    }

    const sqlQuery = sqlGenerationResult.query;
    console.log("✅ Context-aware SQL generation completed successfully");

    // Step 2: Execute the SQL query against the database
    console.log("🔄 Step 2: Executing SQL query...");
    const executionResult = await executeSQLQuery(sqlQuery);

    if (!executionResult.success) {
      console.log("❌ SQL execution failed, returning error to user");
      const errorResponse = `I generated a SQL query but couldn't execute it: ${executionResult.reason}`;
      conversationState.addMessage("assistant", errorResponse);
      conversationManager.updateSession(userMessage, errorResponse, {
        error: true,
      });
      return errorResponse;
    }

    console.log("✅ SQL execution completed successfully");

    // Store query information in conversation state
    const queryPurpose = `Query to answer: ${userMessage}`;
    conversationState.storeQuery(sqlQuery, queryPurpose, executionResult);

    // Step 3: Generate context-aware natural language response
    console.log(
      "🔄 Step 3: Generating context-aware natural language response..."
    );
    const naturalLanguageResponse = await generateNaturalLanguageResponse(
      userMessage,
      sqlQuery,
      executionResult,
      context
    );

    // Add assistant response to conversation state
    conversationState.addMessage("assistant", naturalLanguageResponse);

    // Update conversation context
    conversationState.updateContext(`Database query about: ${userMessage}`);

    // Update conversation manager session
    const metadata = {
      contextUsed: false,
      lastQueryPurpose: queryPurpose,
      rowCount: executionResult.rowCount,
      sqlQuery: sqlQuery,
    };
    
    conversationManager.updateSession(userMessage, naturalLanguageResponse, metadata);
    
    // Save to MongoDB
    await saveChatToMongo({
      conversationId: sessionId || conversationManager.activeSessionId,
      message: userMessage,
      response: naturalLanguageResponse,
      metadata
    });

    console.log("🎉 Intelligent workflow completed successfully!");
    console.log(
      `📤 Returning response to user (${naturalLanguageResponse.length} characters)`
    );

    return naturalLanguageResponse;
  } catch (error) {
    console.error("❌ Fatal error in generateResponse:", error);
    console.error("🔍 Error details:", error.stack);
    const errorResponse =
      "I apologize, but I encountered an error while processing your request. Please try again.";
    conversationState.addMessage("assistant", errorResponse);
    if (conversationManager.getActiveSession()) {
      conversationManager.updateSession(userMessage, errorResponse, {
        error: true,
      });
    }
    return errorResponse;
  }
}

// Helper function to get database connection status
export async function checkDatabaseConnection() {
  try {
    console.log("🔌 Checking database connection...");
    await query("SELECT 1");
    console.log("✅ Database connection successful");
    return { connected: true, message: "Database connection successful" };
  } catch (error) {
    console.error("❌ Database connection failed:", error.message);
    return {
      connected: false,
      message: `Database connection failed: ${error.message}`,
    };
  }
}

// Export conversation state and manager for external access
export { conversationState, conversationManager };

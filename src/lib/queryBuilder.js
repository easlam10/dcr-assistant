/**
 * Query Builder Module
 *
 * This module uses OpenAI's GPT models to generate SQL queries based on
 * schema analysis and natural language queries.
 */
import OpenAI from "openai";
import { query } from "./db";
import { formatSchemaContext } from "./simpleVectorSchemaAnalyzer";

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env.GPT_API_KEY,
});

/**
 * Generate a SQL query using GPT based on schema analysis
 * @param {string} userQuery - User's natural language query
 * @param {Object} schemaAnalysis - Schema analysis from analyzeSchemaForQuery
 * @param {Object} conversationContext - Optional conversation context
 * @returns {Promise<Object>} Generated SQL query or error
 */
export async function generateSQLQuery(
  userQuery,
  schemaAnalysis,
  conversationContext = null
) {
  try {
    console.log(`🤖 Generating SQL query for: "${userQuery}"`);

    // Format schema context
    const schemaContext = formatSchemaContext(schemaAnalysis);

    // Build prompt for GPT
    let prompt = `You are an expert SQL query generator.

${schemaContext}

# User Query
${userQuery}`;

    // Add conversation context if available
    if (
      conversationContext &&
      conversationContext.recentMessages &&
      conversationContext.recentMessages.length > 0
    ) {
      prompt += `\n\n# Conversation Context\n${conversationContext.recentMessages
        .slice(-3)
        .map((msg) => `${msg.role}: ${msg.content}`)
        .join("\n")}`;
    }

    // Add instructions for SQL generation
    prompt += `\n\n# Instructions
- Generate a valid MySQL 5.7+ SQL query to answer the user's question
- Use only the schema information provided above
- Use proper JOIN syntax with table aliases
- Only write SELECT queries (no INSERT, UPDATE, or DELETE)
- Do NOT add semicolons at the end
- Do NOT add LIMIT clauses (the system will add them automatically when needed)
- For COUNT queries, use COUNT(*) format
- Return ONLY the SQL query, no explanations, backticks, or additional text
- Ensure proper spacing and formatting

# SQL Query
`;

    console.log("📤 Sending query generation prompt to OpenAI...");

    // Call OpenAI API with powerful model
    const response = await openai.chat.completions.create({
      model: "gpt-4-turbo-preview", // Using powerful model for SQL generation
      messages: [
        {
          role: "system",
          content:
            "You are an expert SQL query generator for MySQL 5.7+. Generate clean, valid SQL queries without semicolons, backticks, or LIMIT clauses. Focus on accuracy and proper syntax.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0.1, // Low temperature for more deterministic output
    });

    // Extract SQL query from response
    const sqlQuery = response.choices[0].message.content.trim();

    // Basic validation to ensure we got a SQL query
    if (
      !sqlQuery.toUpperCase().includes("SELECT") ||
      !sqlQuery.toUpperCase().includes("FROM")
    ) {
      throw new Error(
        "Generated content does not appear to be a valid SQL query"
      );
    }

    console.log(`✅ Successfully generated SQL query: ${sqlQuery}`);

    return {
      success: true,
      query: sqlQuery,
      schemaAnalysis,
    };
  } catch (error) {
    console.error(`❌ Error generating SQL query: ${error.message}`);
    return {
      success: false,
      reason: error.message,
    };
  }
}

/**
 * Detect the type of SQL query to determine if LIMIT is needed
 * @param {string} sqlQuery - SQL query to analyze
 * @returns {Object} Query type information
 */
function detectQueryType(sqlQuery) {
  const normalizedQuery = sqlQuery.trim().toUpperCase();

  // Check if it's an aggregate query (COUNT, SUM, AVG, MAX, MIN, etc.)
  const aggregateFunctions = [
    "COUNT(",
    "SUM(",
    "AVG(",
    "MAX(",
    "MIN(",
    "GROUP_CONCAT(",
  ];
  const isAggregate = aggregateFunctions.some((func) =>
    normalizedQuery.includes(func)
  );

  // Check if it's a simple COUNT(*) query
  const isSimpleCount =
    normalizedQuery.includes("COUNT(*)") &&
    !normalizedQuery.includes("GROUP BY");

  // Check if it's a DISTINCT query
  const isDistinct = normalizedQuery.includes("DISTINCT");

  // Check if it's a complex query with JOINs
  const isComplex =
    normalizedQuery.includes("JOIN") ||
    normalizedQuery.includes("GROUP BY") ||
    normalizedQuery.includes("HAVING");

  return {
    isAggregate,
    isSimpleCount,
    isDistinct,
    isComplex,
    needsLimit: !isSimpleCount && !isAggregate, // Only add LIMIT if not a simple aggregate
  };
}

/**
 * Clean and normalize SQL query
 * @param {string} sqlQuery - Raw SQL query
 * @returns {string} Cleaned query
 */
function cleanSQLQuery(sqlQuery) {
  let cleanQuery = sqlQuery
    .replace(/```sql|```/g, "") // Remove code blocks
    .replace(/;/g, "") // Remove semicolons
    .trim();

  // Remove trailing whitespace and ensure proper spacing
  cleanQuery = cleanQuery.replace(/\s+/g, " ").trim();

  return cleanQuery;
}

/**
 * Ensure the SQL query is safe to execute
 * @param {string} sqlQuery - SQL query to validate
 * @returns {Object} Validation result
 */
export function validateSQLQuery(sqlQuery) {
  try {
    console.log(`🔍 Validating SQL query: ${sqlQuery}`);

    // Clean up the query first
    let cleanQuery = cleanSQLQuery(sqlQuery);
    console.log(`🧹 Cleaned query: ${cleanQuery}`);

    // Check for non-SELECT operations
    const normalizedQuery = cleanQuery.trim().toUpperCase();

    // First word must be SELECT
    const firstWord = normalizedQuery.split(/\s+/)[0];
    if (firstWord !== "SELECT") {
      return {
        isValid: false,
        reason: "Only SELECT queries are allowed for security",
      };
    }

    // Check for dangerous operations
    if (
      normalizedQuery.includes("INSERT INTO") ||
      normalizedQuery.includes("UPDATE ") ||
      normalizedQuery.includes("DELETE FROM") ||
      normalizedQuery.includes("DROP TABLE") ||
      normalizedQuery.includes("TRUNCATE TABLE") ||
      normalizedQuery.includes("ALTER TABLE")
    ) {
      return {
        isValid: false,
        reason: "Only SELECT queries are allowed for security",
      };
    }

    // Detect query type to determine if LIMIT is needed
    const queryType = detectQueryType(cleanQuery);
    console.log(`📊 Query type analysis:`, queryType);

    // Add LIMIT only if needed and not already present
    let finalQuery = cleanQuery;
    if (!normalizedQuery.includes("LIMIT") && queryType.needsLimit) {
      finalQuery = `${cleanQuery} LIMIT 100`;
      console.log(`➕ Added LIMIT 100 to query`);
    } else if (queryType.isSimpleCount || queryType.isAggregate) {
      console.log(`ℹ️ Skipping LIMIT for aggregate query`);
    } else if (normalizedQuery.includes("LIMIT")) {
      console.log(`ℹ️ Query already has LIMIT clause`);
    }

    console.log(`✅ Final validated query: ${finalQuery}`);

    return {
      isValid: true,
      query: finalQuery,
      queryType: queryType,
      wasModified: finalQuery !== cleanQuery,
    };
  } catch (error) {
    console.error(`❌ Query validation error: ${error.message}`);
    return {
      isValid: false,
      reason: `Validation error: ${error.message}`,
    };
  }
}

/**
 * Execute the SQL query with safety checks
 * @param {string} sqlQuery - SQL query to execute
 * @returns {Promise<Object>} Query results or error
 */
export async function executeSQLQuerySafely(sqlQuery) {
  try {
    console.log(`🚀 Starting SQL query execution...`);

    // Validate query first
    const validation = validateSQLQuery(sqlQuery);
    if (!validation.isValid) {
      throw new Error(validation.reason);
    }

    const finalQuery = validation.query;
    console.log(`🔍 Executing validated query: ${finalQuery}`);

    // Check MySQL version first
    try {
      const versionResults = await query("SELECT VERSION() as version");
      console.log(
        `🔍 MySQL Version: ${versionResults[0]?.version || "Unknown"}`
      );
    } catch (versionError) {
      console.log(
        `⚠️ Could not determine MySQL version: ${versionError.message}`
      );
    }

    // Execute query
    const results = await query(finalQuery);

    console.log(
      `✅ Query executed successfully, returned ${results.length} rows`
    );

    return {
      success: true,
      results: results,
      rowCount: results.length,
      query: finalQuery,
      queryType: validation.queryType,
      wasModified: validation.wasModified,
      executionTime: new Date().toISOString(),
    };
  } catch (error) {
    console.error(`❌ Error executing SQL query: ${error.message}`);

    // Try to determine if this is a syntax error
    const isSyntaxError =
      error.message.includes("syntax error") ||
      error.message.includes("You have an error in your SQL syntax");

    if (isSyntaxError) {
      console.log(
        "⚠️ This appears to be a SQL syntax error. Attempting to fix common issues..."
      );

      // Try to fix the query by cleaning it more thoroughly
      let fixedQuery = cleanSQLQuery(sqlQuery);
      console.log(`🔧 Attempting to execute cleaned query: ${fixedQuery}`);

      try {
        const validation = validateSQLQuery(fixedQuery);
        if (validation.isValid) {
          const results = await query(validation.query);
          console.log(
            `✅ Fixed query executed successfully, returned ${results.length} rows`
          );
          return {
            success: true,
            results: results,
            rowCount: results.length,
            query: validation.query,
            wasFixed: true,
            queryType: validation.queryType,
            wasModified: validation.wasModified,
            executionTime: new Date().toISOString(),
          };
        }
      } catch (fixError) {
        console.error(`❌ Fixed query also failed: ${fixError.message}`);
      }
    }

    return {
      success: false,
      reason: `Database error: ${error.message}`,
      originalQuery: sqlQuery,
      errorType: isSyntaxError ? "syntax" : "execution",
      executionTime: new Date().toISOString(),
    };
  }
}

/**
 * Get query execution summary for logging and debugging
 * @param {Object} executionResult - Result from executeSQLQuerySafely
 * @returns {string} Formatted summary
 */
export function getQueryExecutionSummary(executionResult) {
  if (!executionResult.success) {
    return `❌ Query failed: ${executionResult.reason}`;
  }

  let summary = `✅ Query executed successfully`;

  if (executionResult.wasFixed) {
    summary += ` (was fixed from syntax error)`;
  }

  if (executionResult.wasModified) {
    summary += ` (was modified during validation)`;
  }

  summary += `\n📊 Results: ${executionResult.rowCount} rows`;
  summary += `\n🔍 Query type: ${
    executionResult.queryType?.isAggregate ? "Aggregate" : "Standard"
  }`;

  if (executionResult.queryType?.isSimpleCount) {
    summary += ` (Simple COUNT)`;
  }

  summary += `\n⏱️ Execution time: ${executionResult.executionTime}`;

  return summary;
}

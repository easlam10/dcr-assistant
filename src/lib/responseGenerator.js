/**
 * Response Generator Module
 *
 * This module uses Gemini to generate natural language responses
 * from SQL query results.
 */
import { GoogleGenerativeAI } from "@google/generative-ai";

// Initialize Gemini API
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });

/**
 * Generate a natural language response from SQL query results
 * @param {string} userQuery - Original user query
 * @param {string} sqlQuery - Executed SQL query
 * @param {Object} queryResults - Results from SQL query execution
 * @param {Object} conversationContext - Optional conversation context
 * @returns {Promise<string>} Natural language response
 */
export async function generateNaturalLanguageResponse(
  userQuery,
  sqlQuery,
  queryResults,
  conversationContext = null
) {
  try {
    console.log(`🤖 Generating natural language response for query results...`);

    // Build prompt for response generation
    let prompt = `You are a helpful database assistant.

User Question: "${userQuery}"

SQL Query:
${sqlQuery}

Query Results (${queryResults.rowCount} rows):
${JSON.stringify(queryResults.results, null, 2)}`;

    // Add conversation context if available
    if (
      conversationContext &&
      conversationContext.recentMessages &&
      conversationContext.recentMessages.length > 0
    ) {
      prompt += `\n\nConversation Context:
${conversationContext.recentMessages
  .slice(-2)
  .map((msg) => `${msg.role}: ${msg.content}`)
  .join("\n")}`;
    }

    prompt += `\n\nInstructions:
1. Answer the user's question directly based on the query results
2. Be concise and conversational
3. Include relevant numbers or statistics from the results
4. If there are many rows, summarize the key insights
5. Keep your response natural and helpful

Response:`;

    // Call Gemini API
    console.log("📤 Sending response generation prompt to Gemini...");
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const naturalLanguageResponse = response.text();

    console.log(`✅ Generated natural language response successfully`);

    return naturalLanguageResponse;
  } catch (error) {
    console.error(`❌ Error generating response: ${error.message}`);
    return `I found the data you requested (${queryResults.rowCount} rows), but I encountered an error while formatting the response.`;
  }
}

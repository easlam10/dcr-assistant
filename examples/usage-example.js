/**
 * Example usage of the DCR Assistant AI system
 */

import MCPServer from "../src/mcp/server.js";

async function exampleUsage() {
  const mcpServer = new MCPServer();

  try {
    // Initialize the server
    console.log("🚀 Initializing DCR Assistant...");
    await mcpServer.initialize();
    console.log("✅ Server ready!");

    // Example 1: Database Query (SQL Tool)
    console.log("\n📊 Example 1: Database Query");
    console.log("Query: 'Show me all campuses'");

    const sqlRequest = {
      id: "1",
      method: "process_query",
      params: {
        query: "Show me all campuses",
        conversationHistory: [],
      },
    };

    const sqlResponse = await mcpServer.handleRequest(sqlRequest);
    console.log("Response:", JSON.stringify(sqlResponse.result, null, 2));

    // Example 2: Conversational Query (Memory Tool)
    console.log("\n💬 Example 2: Conversational Query");
    console.log("Query: 'Create a table of that data'");

    const memoryRequest = {
      id: "2",
      method: "process_query",
      params: {
        query: "Create a table of that data",
        conversationHistory: [
          { role: "user", content: "Show me all campuses" },
          { role: "assistant", content: "Here are the campuses..." },
        ],
      },
    };

    const memoryResponse = await mcpServer.handleRequest(memoryRequest);
    console.log("Response:", JSON.stringify(memoryResponse.result, null, 2));

    // Example 3: Table Search
    console.log("\n🔍 Example 3: Table Search");
    console.log("Query: 'student information'");

    const searchRequest = {
      id: "3",
      method: "search_tables",
      params: {
        query: "student information",
        limit: 3,
      },
    };

    const searchResponse = await mcpServer.handleRequest(searchRequest);
    console.log("Response:", JSON.stringify(searchResponse.result, null, 2));

    // Example 4: Get Conversation Memory
    console.log("\n🧠 Example 4: Get Conversation Memory");

    const memoryGetRequest = {
      id: "4",
      method: "get_conversation_memory",
      params: {},
    };

    const memoryGetResponse = await mcpServer.handleRequest(memoryGetRequest);
    console.log("Memory:", JSON.stringify(memoryGetResponse.result, null, 2));

    // Example 5: Server Status
    console.log("\n📈 Example 5: Server Status");
    const status = mcpServer.getStatus();
    console.log("Status:", JSON.stringify(status, null, 2));
  } catch (error) {
    console.error("❌ Error:", error.message);
  } finally {
    // Cleanup
    await mcpServer.shutdown();
    console.log("\n🔌 Server shutdown complete");
  }
}

// Run the example
exampleUsage();

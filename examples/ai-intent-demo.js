/**
 * Demo script showing AI-based intent analysis
 */

import ReasoningModel from "../src/ai/reasoningModel.js";

async function demonstrateIntentAnalysis() {
  const reasoningModel = new ReasoningModel();

  try {
    console.log("🚀 Initializing Reasoning Model for Intent Analysis Demo...");
    await reasoningModel.initialize();
    console.log("✅ Model ready!");

    // Test cases for intent analysis
    const testCases = [
      {
        query: "Show me all campuses in Lahore",
        context: [],
        expected: "sql_query",
        description: "Direct data retrieval request",
      },
      {
        query: "How many students are enrolled?",
        context: [],
        expected: "sql_query",
        description: "Statistical query requiring database access",
      },
      {
        query: "Create a table showing campus data",
        context: [
          {
            role: "assistant",
            content: "Here are the campuses...",
            toolUsed: "sql",
          },
        ],
        expected: "memory_query",
        description: "Follow-up request for data presentation after SQL query",
      },
      {
        query: "Help me understand the database structure",
        context: [],
        expected: "memory_query",
        description: "Instructional request for explanation",
      },
      {
        query: "What are the different types of programs offered?",
        context: [],
        expected: "sql_query",
        description: "Question about existing data entities",
      },
      {
        query: "Can you explain how the fee collection system works?",
        context: [],
        expected: "memory_query",
        description: "Request for system explanation",
      },
      {
        query: "Find staff members who joined this year",
        context: [],
        expected: "sql_query",
        description: "Complex query with filtering conditions",
      },
      {
        query: "Generate a report for management",
        context: [
          {
            role: "assistant",
            content: "I found 5 campuses...",
            toolUsed: "sql",
          },
        ],
        expected: "memory_query",
        description:
          "Follow-up request for report generation after data retrieval",
      },
    ];

    console.log("\n🧠 Testing AI-based Intent Analysis...\n");

    for (let i = 0; i < testCases.length; i++) {
      const testCase = testCases[i];
      console.log(`\n📋 Test Case ${i + 1}: ${testCase.description}`);
      console.log(`Query: "${testCase.query}"`);
      console.log(`Expected: ${testCase.expected}`);

      // Analyze intent
      const intent = await reasoningModel.determineIntent(
        testCase.query,
        testCase.context
      );

      console.log(`\n🤖 AI Analysis:`);
      console.log(`   Type: ${intent.type}`);
      console.log(`   Confidence: ${(intent.confidence * 100).toFixed(1)}%`);
      console.log(`   Reasoning: ${intent.reasoning}`);

      // Show detailed analysis if available
      if (intent.analysis) {
        console.log(`\n📊 Detailed Analysis:`);
        console.log(
          `   SQL Score: ${intent.analysis.sqlIndicators?.totalScore || 0}`
        );
        console.log(
          `   Memory Score: ${
            intent.analysis.memoryIndicators?.totalScore || 0
          }`
        );
        console.log(`   Context Analysis:`, intent.analysis.contextAnalysis);
        console.log(`   Complexity:`, intent.analysis.complexityAnalysis);
      }

      // Check if prediction matches expected
      const isCorrect = intent.type === testCase.expected;
      console.log(
        `\n${isCorrect ? "✅" : "❌"} Result: ${
          isCorrect ? "CORRECT" : "INCORRECT"
        }`
      );

      console.log("─".repeat(80));
    }

    // Test conversation flow
    console.log("\n🔄 Testing Conversation Flow...\n");

    const conversationFlow = [
      "Show me all campuses",
      "How many students are in each campus?",
      "Create a table with this data",
      "Can you explain the campus structure?",
      "What are the different program types?",
    ];

    let conversationHistory = [];

    for (let i = 0; i < conversationFlow.length; i++) {
      const query = conversationFlow[i];
      console.log(`\n💬 Turn ${i + 1}: "${query}"`);

      const intent = await reasoningModel.determineIntent(
        query,
        conversationHistory
      );

      console.log(
        `   Intent: ${intent.type} (${(intent.confidence * 100).toFixed(
          1
        )}% confidence)`
      );
      console.log(`   Reasoning: ${intent.reasoning}`);

      // Simulate adding to conversation history
      conversationHistory.push({
        role: "user",
        content: query,
        timestamp: new Date(),
      });

      conversationHistory.push({
        role: "assistant",
        content: `Response to: ${query}`,
        toolUsed: intent.type === "sql_query" ? "sql" : "memory",
        timestamp: new Date(),
      });
    }

    console.log("\n🎉 Intent Analysis Demo Complete!");
  } catch (error) {
    console.error("❌ Demo failed:", error.message);
  } finally {
    await reasoningModel.close();
    console.log("\n🔌 Model connection closed");
  }
}

// Run the demo
demonstrateIntentAnalysis();

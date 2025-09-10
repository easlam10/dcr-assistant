import { NextResponse } from "next/server";
import ReasoningModel from "@/ai/reasoningModel";
import { checkDatabaseConnection } from "@/lib/db";

// Initialize the reasoning model
const reasoningModel = new ReasoningModel();
let isModelReady = false;
let initializationPromise = null;

// Start initialization immediately
initializationPromise = reasoningModel
  .initialize()
  .then(() => {
    isModelReady = true;
    console.log("✅ Reasoning Model ready");
  })
  .catch((error) => {
    console.error(`❌ Error initializing reasoning model: ${error.message}`);
    throw error;
  });

export async function POST(request) {
  try {
    console.log("🚀 Chat API endpoint called");

    const { message, conversationId, conversationContext } =
      await request.json();
    console.log(`📨 Received message: "${message}"`);
    console.log(`🆔 Conversation ID: ${conversationId || "Not provided"}`);
    console.log(`🧠 Conversation Context: ${conversationContext || "None"}`);

    if (!message || typeof message !== "string") {
      console.log("❌ Invalid message format");
      return NextResponse.json(
        { error: "Message is required and must be a string" },
        { status: 400 }
      );
    }

    // Check database connection first
    console.log("🔌 Checking database connection...");
    const dbStatus = await checkDatabaseConnection();
    if (!dbStatus.connected) {
      console.log("❌ Database connection failed");
      return NextResponse.json(
        {
          error: "Database connection failed",
          details: dbStatus.message,
        },
        { status: 503 }
      );
    }
    console.log("✅ Database connection verified");

    // Wait for model initialization if not ready
    if (!isModelReady) {
      console.log("⏳ Model not ready, waiting for initialization...");
      try {
        await initializationPromise;
        console.log("✅ Model initialization completed");
      } catch (error) {
        console.error("❌ Model initialization failed:", error.message);
        return NextResponse.json(
          {
            error: "Model initialization failed",
            message: "The AI system failed to initialize. Please try again.",
          },
          { status: 500 }
        );
      }
    }

    // Process the message using the reasoning model directly
    console.log("🤖 Processing message with reasoning model...");
    const result = await reasoningModel.processQuery(
      message,
      conversationContext || []
    );
    console.log("✅ Message processed successfully");

    // Return the response
    console.log("📤 Sending response to client");

    return NextResponse.json({
      success: true,
      conversationId: conversationId,
      response: result.response,
      intent: result.intent,
      toolUsed: result.toolUsed,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("❌ Chat API error:", error);
    console.error("🔍 Error stack:", error.stack);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

// GET handler for listing sessions
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get("limit") || "10", 10);

    // Get all sessions
    const sessions = await listSessions(limit);

    return NextResponse.json({
      sessions,
      count: sessions.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("❌ Error listing sessions:", error);
    return NextResponse.json(
      { error: "Failed to list sessions" },
      { status: 500 }
    );
  }
}

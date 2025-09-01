import { NextResponse } from "next/server";
import {
  initialize,
  processMessage,
  listSessions,
  getConversationHistory,
} from "@/lib/sqlProcessor";
import { checkDatabaseConnection } from "@/lib/db";

// Initialize the system when the module is loaded
initialize().catch((error) => {
  console.error(
    `❌ Error initializing intelligent SQL system: ${error.message}`
  );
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

    // Process the message using the intelligent SQL system
    console.log("🤖 Processing message with intelligent SQL system...");
    const result = await processMessage(message, conversationId);
    console.log("✅ Message processed successfully");

    // Prepare response metadata from the result
    const responseMetadata = result.metadata || {
      conversationId: result.conversationId || conversationId,
      timestamp: new Date().toISOString(),
      mode: "sql",
      cached: false,
      contextUsed: false,
      entitiesTracked: [],
      conversationLength: 0,
      rowCount: 0,
    };

    console.log("📊 Response metadata:", responseMetadata);
    console.log("📤 Sending response to client");

    return NextResponse.json({
      response: result.response,
      metadata: responseMetadata,
      timestamp: new Date().toISOString(),
      mode: "sql",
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

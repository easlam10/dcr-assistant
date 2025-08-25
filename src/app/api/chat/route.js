import { NextResponse } from "next/server";
import {
  generateResponse,
  checkDatabaseConnection,
  conversationState,
  getChatHistory
} from "@/lib/openai";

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

    // Generate AI response using the SQL file and executing queries
    console.log("🤖 Starting AI response generation...");
    const aiResponse = await generateResponse(message);
    console.log("✅ AI response generated successfully");

    // Get current conversation state for response metadata
    const currentContext = conversationState.getContextForPrompt();
    const conversationSummary = conversationState.getConversationSummary();

    // Prepare response metadata
    const responseMetadata = {
      conversationId: conversationId || `conv_${Date.now()}`,
      timestamp: new Date().toISOString(),
      mode: "execute",
      sqlFileUsed: true,
      contextUsed: currentContext.lastQuery ? true : false,
      entitiesTracked: Object.keys(currentContext.entities || {}),
      conversationLength: currentContext.recentMessages?.length || 0,
      lastQueryPurpose: currentContext.lastQueryPurpose || null,
      conversationSummary: conversationSummary,
    };

    console.log("📊 Response metadata:", responseMetadata);
    console.log("📤 Sending response to client");

    return NextResponse.json({
      response: aiResponse,
      metadata: responseMetadata,
      conversationContext: currentContext.conversationContext || null,
      timestamp: new Date().toISOString(),
      mode: "execute",
      sqlFileUsed: true,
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

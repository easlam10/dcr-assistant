import { NextResponse } from "next/server";
import { conversationManager } from "@/lib/conversationManager";

export async function GET(request) {
  try {
    console.log("🚀 Chat messages API endpoint called");

    // Get conversationId from URL search parameters
    const { searchParams } = new URL(request.url);
    const conversationId = searchParams.get("conversationId");

    if (!conversationId) {
      console.log("❌ Missing conversationId parameter");
      return NextResponse.json(
        { error: "Conversation ID is required" },
        { status: 400 }
      );
    }

    console.log(`🔍 Fetching messages for conversation: ${conversationId}`);

    // Get messages from conversation manager
    const messages = await conversationManager.getConversationMessages(conversationId);

    // Get conversation context from the most recent message if available
    let context = null;
    if (messages.length > 0 && messages[messages.length - 1].metadata) {
      context = messages[messages.length - 1].metadata.context || null;
    }

    console.log(
      `✅ Found ${messages.length} messages for conversation ${conversationId}`
    );

    return NextResponse.json({
      conversationId,
      messages,
      context,
      count: messages.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("❌ Chat messages API error:", error);
    return NextResponse.json(
      { error: "Failed to fetch conversation messages" },
      { status: 500 }
    );
  }
}

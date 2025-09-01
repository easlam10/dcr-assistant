import { NextResponse } from "next/server";
import { conversationManager } from "@/lib/conversationManager";

export async function GET() {
  try {
    console.log("🚀 Chat history API endpoint called");
    
    // Get chat history from MongoDB (limit to 10 most recent)
    const chats = await conversationManager.getChatHistory(10);
    
    return NextResponse.json({
      chats,
      count: chats.length,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error("❌ Chat history API error:", error);
    return NextResponse.json(
      { error: "Failed to fetch chat history" },
      { status: 500 }
    );
  }
}

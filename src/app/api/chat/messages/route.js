import { NextResponse } from "next/server";
import { MongoClient } from "mongodb";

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

    // Connect to MongoDB with proper SSL configuration for Atlas
    const client = new MongoClient(
      process.env.MONGODB_URI || "mongodb://localhost:27017/dcr-assistant",
      {
        ssl: true,
        tls: true,
        tlsAllowInvalidCertificates: false,
        tlsAllowInvalidHostnames: false,
        retryWrites: true,
        w: "majority",
      }
    );
    await client.connect();

    // Extract database name from the connection string
    const dbName =
      process.env.MONGODB_URI?.split("/").pop()?.split("?")[0] ||
      "dcr-assistant";
    const db = client.db(dbName);
    const chatsCollection = db.collection("chats");

    // Find messages for the specified conversation
    const messages = await chatsCollection
      .find({ conversationId })
      .sort({ timestamp: 1 })
      .toArray();

    // Get conversation context from the most recent message if available
    let context = null;
    if (messages.length > 0 && messages[messages.length - 1].metadata) {
      context = messages[messages.length - 1].metadata.context || null;
    }

    console.log(
      `✅ Found ${messages.length} messages for conversation ${conversationId}`
    );

    await client.close();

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

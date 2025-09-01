/**
 * Enhanced Conversation Manager
 *
 * This module provides better context management to prevent confusion between
 * current and previous questions, and maintains conversation coherence.
 */
import { MongoClient } from "mongodb";

class EnhancedConversationManager {
  constructor() {
    this.sessions = new Map();
    this.contextWindow = 5; // Keep last 5 exchanges for context
    this.maxContextTokens = 2000; // Limit context size
  }

  /**
   * Create a new conversation session
   */
  createSession(conversationId) {
    const session = {
      id: conversationId,
      messages: [],
      context: {
        currentTopic: null,
        relevantTables: [],
        lastQueryIntent: null,
        conversationSummary: null,
        entityMentions: [],
        tableUsageHistory: [],
      },
      metadata: {
        createdAt: new Date(),
        lastActivity: new Date(),
        totalMessages: 0,
      },
    };

    this.sessions.set(conversationId, session);
    console.log(`✅ Created new session: ${conversationId}`);
    return session;
  }

  /**
   * Add a message to the conversation
   */
  addMessage(conversationId, role, content, metadata = {}) {
    let session = this.sessions.get(conversationId);
    if (!session) {
      session = this.createSession(conversationId);
    }

    const message = {
      role,
      content,
      timestamp: new Date(),
      metadata: {
        ...metadata,
        tokens: this.estimateTokens(content),
        contextRelevance: this.calculateContextRelevance(
          content,
          session.context
        ),
      },
    };

    session.messages.push(message);
    session.metadata.lastActivity = new Date();
    session.metadata.totalMessages++;

    // Update context based on the new message
    this.updateContext(session, message);

    // Maintain context window
    this.maintainContextWindow(session);

    console.log(`📝 Added ${role} message to session ${conversationId}`);
    return session;
  }

  /**
   * Update conversation context based on new message
   */
  updateContext(session, message) {
    if (message.role === "user") {
      // Extract current topic and intent
      const topicAnalysis = this.analyzeTopic(message.content);
      session.context.currentTopic = topicAnalysis.topic;
      session.context.lastQueryIntent = topicAnalysis.intent;

      // Extract simple entities (just strings, not objects)
      const entities = this.extractSimpleEntities(message.content);
      entities.forEach((entity) => {
        if (!session.context.entityMentions.includes(entity)) {
          session.context.entityMentions.push(entity);
        }
      });

      // Update relevant tables based on current query
      if (message.metadata && message.metadata.relevantTables) {
        session.context.relevantTables = message.metadata.relevantTables;
        session.context.tableUsageHistory.push({
          tables: message.metadata.relevantTables,
          timestamp: new Date(),
          query: message.content,
        });
      }
    }

    // Generate conversation summary if needed
    if (session.messages.length % 10 === 0) {
      session.context.conversationSummary =
        this.generateConversationSummary(session);
    }
  }

  /**
   * Analyze the topic and intent of a user message
   */
  analyzeTopic(content) {
    const lowerContent = content.toLowerCase();

    // Topic detection
    let topic = "general";
    if (
      lowerContent.includes("student") ||
      lowerContent.includes("applicant")
    ) {
      topic = "student_management";
    } else if (
      lowerContent.includes("staff") ||
      lowerContent.includes("faculty") ||
      lowerContent.includes("employee")
    ) {
      topic = "staff_management";
    } else if (
      lowerContent.includes("campus") ||
      lowerContent.includes("location")
    ) {
      topic = "campus_management";
    } else if (lowerContent.includes("attendance")) {
      topic = "attendance_tracking";
    }

    // Intent detection
    let intent = "query";
    if (lowerContent.includes("count") || lowerContent.includes("how many")) {
      intent = "count";
    } else if (lowerContent.includes("list") || lowerContent.includes("show")) {
      intent = "list";
    } else if (
      lowerContent.includes("find") ||
      lowerContent.includes("search")
    ) {
      intent = "search";
    }

    return { topic, intent };
  }

  /**
   * Extract simple entities from user message (just strings)
   */
  extractSimpleEntities(content) {
    const entities = [];

    // Extract campus names
    if (content.match(/jail\s*road/i)) {
      entities.push("jail road");
    }
    if (content.match(/boys?\s*campus/i)) {
      entities.push("boys campus");
    }
    if (content.match(/girls?\s*campus/i)) {
      entities.push("girls campus");
    }
    if (content.match(/main\s*campus/i)) {
      entities.push("main campus");
    }

    // Extract other entities
    if (content.match(/faculty|staff|employee/i)) {
      entities.push("faculty");
    }
    if (content.match(/student|applicant/i)) {
      entities.push("student");
    }
    if (content.match(/attendance/i)) {
      entities.push("attendance");
    }

    return entities;
  }



  /**
   * Calculate context relevance score
   */
  calculateContextRelevance(content, context) {
    let relevance = 0;

    // Check if content relates to current topic
    if (
      context.currentTopic &&
      this.contentMatchesTopic(content, context.currentTopic)
    ) {
      relevance += 0.4;
    }

    // Check if content uses previously mentioned entities
    if (context.entityMentions.length > 0) {
      const entityMatches = context.entityMentions.filter((entity) => 
        content.toLowerCase().includes(entity.toLowerCase())
      );
      relevance += (entityMatches.length / context.entityMentions.length) * 0.3;
    }

    // Check if content references previously used tables
    if (context.relevantTables.length > 0) {
      const tableMatches = context.relevantTables.filter((table) =>
        content.toLowerCase().includes(table.toLowerCase())
      );
      relevance += (tableMatches.length / context.relevantTables.length) * 0.3;
    }

    return Math.min(relevance, 1.0);
  }

  /**
   * Check if content matches a topic
   */
  contentMatchesTopic(content, topic) {
    const lowerContent = content.toLowerCase();

    switch (topic) {
      case "student_management":
        return (
          lowerContent.includes("student") || lowerContent.includes("applicant")
        );
      case "staff_management":
        return (
          lowerContent.includes("staff") ||
          lowerContent.includes("faculty") ||
          lowerContent.includes("employee")
        );
      case "campus_management":
        return (
          lowerContent.includes("campus") || lowerContent.includes("location")
        );
      case "attendance_tracking":
        return (
          lowerContent.includes("attendance") ||
          lowerContent.includes("present") ||
          lowerContent.includes("absent")
        );
      default:
        return true;
    }
  }

  /**
   * Get relevant context for query generation
   */
  getQueryContext(conversationId, currentQuery) {
    const session = this.sessions.get(conversationId);
    if (!session) return null;

    const context = {
      currentQuery,
      relevantTables: session.context.relevantTables,
      entityMentions: session.context.entityMentions,
      topic: session.context.currentTopic,
      intent: session.context.lastQueryIntent,
      recentMessages: this.getRelevantRecentMessages(session, currentQuery),
      conversationSummary: session.context.conversationSummary,
    };

    return context;
  }

  /**
   * Get relevant recent messages for context
   */
  getRelevantRecentMessages(session, currentQuery) {
    const recentMessages = session.messages.slice(-this.contextWindow * 2);

    // Filter messages by relevance to current query
    return recentMessages
      .filter((msg) => msg.metadata && msg.metadata.contextRelevance > 0.3)
      .map((msg) => ({
        role: msg.role,
        content: msg.content,
        relevance: msg.metadata?.contextRelevance || 0,
        timestamp: msg.timestamp,
      }))
      .sort((a, b) => b.relevance - a.relevance)
      .slice(0, this.contextWindow);
  }

  /**
   * Maintain context window to prevent context overflow
   */
  maintainContextWindow(session) {
    if (session.messages.length > this.contextWindow * 2) {
      // Keep only the most recent and most relevant messages
      const relevantMessages = session.messages
        .filter((msg) => msg.metadata && msg.metadata.contextRelevance > 0.2)
        .slice(-this.contextWindow);

      const recentMessages = session.messages.slice(-this.contextWindow);

      // Combine and deduplicate
      const allMessages = [
        ...new Set([...relevantMessages, ...recentMessages]),
      ];
      session.messages = allMessages.sort((a, b) => a.timestamp - b.timestamp);
    }
  }

  /**
   * Generate conversation summary
   */
  generateConversationSummary(session) {
    const userMessages = session.messages.filter((msg) => msg.role === "user");
    const topics = userMessages.map(
      (msg) => this.analyzeTopic(msg.content).topic
    );

    return {
      mainTopics: [...new Set(topics)],
      totalQueries: userMessages.length,
      lastActivity: session.metadata.lastActivity,
      commonEntities: session.context.entityMentions,
    };
  }

  /**
   * Estimate token count (rough approximation)
   */
  estimateTokens(text) {
    return Math.ceil(text.length / 4);
  }

  /**
   * Get session statistics
   */
  getSessionStats(conversationId) {
    const session = this.sessions.get(conversationId);
    if (!session) return null;

    return {
      totalMessages: session.metadata.totalMessages,
      currentTopic: session.context.currentTopic,
      entityCount: session.context.entityMentions.length,
      tableUsageCount: session.context.tableUsageHistory.length,
      lastActivity: session.metadata.lastActivity,
    };
  }

  /**
   * Clear old sessions
   */
  cleanupOldSessions(maxAge = 24 * 60 * 60 * 1000) {
    // 24 hours
    const now = new Date();
    for (const [id, session] of this.sessions.entries()) {
      if (now - session.metadata.lastActivity > maxAge) {
        this.sessions.delete(id);
        console.log(`🗑️ Cleaned up old session: ${id}`);
      }
    }
  }
}

export const enhancedConversationManager = new EnhancedConversationManager();

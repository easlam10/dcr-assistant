// Conversation Manager Utility
// Handles conversation persistence, session management, and advanced context handling

// Note: We'll handle conversationState internally to avoid circular dependencies

export class ConversationManager {
  constructor() {
    this.sessions = new Map(); // Store multiple conversation sessions
    this.activeSessionId = null;
    this.maxSessions = 5; // Maximum number of sessions to keep in memory
  }

  // Create a new conversation session
  createSession(sessionId = null) {
    const id = sessionId || `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    // Store session
    this.sessions.set(id, {
      id,
      createdAt: new Date().toISOString(),
      lastActivity: new Date().toISOString(),
      messageCount: 0,
      context: null,
      entities: new Map(),
      queries: [],
      messages: []
    });
    
    this.activeSessionId = id;
    console.log(`🆕 Created new conversation session: ${id}`);
    
    return id;
  }

  // Switch to an existing session
  switchSession(sessionId) {
    if (!this.sessions.has(sessionId)) {
      console.log(`❌ Session ${sessionId} not found, creating new one`);
      return this.createSession(sessionId);
    }

    // Set active session
    this.activeSessionId = sessionId;
    console.log(`🔄 Switched to session: ${sessionId}`);
    return sessionId;
  }

  // Get current active session
  getActiveSession() {
    if (!this.activeSessionId || !this.sessions.has(this.activeSessionId)) {
      return null;
    }
    return this.sessions.get(this.activeSessionId);
  }

  // Update session with new activity
  updateSession(message, response, metadata = {}) {
    if (!this.activeSessionId) {
      this.createSession();
    }

    const session = this.sessions.get(this.activeSessionId);
    if (!session) return;

    // Update session data
    session.lastActivity = new Date().toISOString();
    session.messageCount += 2; // User message + AI response
    session.context = metadata.context || session.context;
    
    // Store message in session
    if (!session.messages) session.messages = [];
    session.messages.push({
      role: 'user',
      content: message,
      timestamp: new Date().toISOString()
    });
    session.messages.push({
      role: 'assistant',
      content: response,
      timestamp: new Date().toISOString(),
      metadata
    });

    // Store query information
    if (metadata.lastQueryPurpose) {
      session.queries.push({
        query: metadata.lastQueryPurpose,
        timestamp: new Date().toISOString(),
        results: metadata.rowCount || 0
      });
    }

    console.log(`📝 Updated session ${this.activeSessionId}: ${session.messageCount} messages`);
  }

  // Get session summary
  getSessionSummary(sessionId = null) {
    const targetSessionId = sessionId || this.activeSessionId;
    if (!targetSessionId || !this.sessions.has(targetSessionId)) {
      return null;
    }

    const session = this.sessions.get(targetSessionId);
    return {
      id: session.id,
      createdAt: session.createdAt,
      lastActivity: session.lastActivity,
      messageCount: session.messageCount,
      context: session.context,
      entityCount: session.entities.size,
      queryCount: session.queries.length,
      duration: this.calculateSessionDuration(session.createdAt, session.lastActivity)
    };
  }

  // Calculate session duration
  calculateSessionDuration(startTime, endTime) {
    const start = new Date(startTime);
    const end = new Date(endTime);
    const diffMs = end - start;
    
    const minutes = Math.floor(diffMs / 60000);
    const seconds = Math.floor((diffMs % 60000) / 1000);
    
    if (minutes > 0) {
      return `${minutes}m ${seconds}s`;
    }
    return `${seconds}s`;
  }

  // List all sessions
  listSessions() {
    const sessionList = [];
    for (const [id, session] of this.sessions) {
      sessionList.push(this.getSessionSummary(id));
    }
    
    // Sort by last activity (most recent first)
    return sessionList.sort((a, b) => 
      new Date(b.lastActivity) - new Date(a.lastActivity)
    );
  }
  
  // Get chat history for UI display
  async getChatHistory(limit = 10) {
    try {
      console.log(`🔍 Getting chat history (limit: ${limit})`);
      
      // Get session list
      const sessions = this.listSessions();
      
      // Convert to chat format for UI
      const chats = sessions.slice(0, limit).map(session => {
        const firstMessage = session.messageCount > 0 && session.messages && session.messages.length > 0 
          ? session.messages[0].content 
          : null;
          
        return {
          conversationId: session.id,
          title: firstMessage ? firstMessage.substring(0, 30) + (firstMessage.length > 30 ? '...' : '') : `Chat ${session.id}`,
          timestamp: session.lastActivity,
          messageCount: session.messageCount,
          message: firstMessage
        };
      });
      
      console.log(`✅ Found ${chats.length} chats in memory`);
      return chats;
    } catch (error) {
      console.error(`❌ Error getting chat history: ${error.message}`);
      return [];
    }
  }
  
  // Get conversation messages for a specific conversation
  async getConversationMessages(conversationId) {
    try {
      console.log(`🔍 Getting messages for conversation: ${conversationId}`);
      
      if (!this.sessions.has(conversationId)) {
        console.log(`❌ Conversation ${conversationId} not found`);
        return [];
      }
      
      const session = this.sessions.get(conversationId);
      
      if (!session.messages || session.messages.length === 0) {
        console.log(`❌ No messages found for conversation ${conversationId}`);
        return [];
      }
      
      console.log(`✅ Found ${session.messages.length} messages for conversation ${conversationId}`);
      return session.messages;
    } catch (error) {
      console.error(`❌ Error getting conversation messages: ${error.message}`);
      return [];
    }
  }
  
  // Save a chat message
  async saveChat(conversationId, message, response, metadata = {}) {
    try {
      console.log(`💾 Saving chat for conversation: ${conversationId}`);
      
      // Create or get session
      let session = this.sessions.get(conversationId);
      if (!session) {
        console.log(`❌ Session ${conversationId} not found, creating new one`);
        this.createSession(conversationId);
        session = this.sessions.get(conversationId);
      }
      
      // Update session with message
      this.updateSession(message, response, metadata);
      
      console.log(`✅ Chat saved successfully for conversation ${conversationId}`);
      return true;
    } catch (error) {
      console.error(`❌ Error saving chat: ${error.message}`);
      return false;
    }
  }

  // Delete a session
  deleteSession(sessionId) {
    if (this.sessions.has(sessionId)) {
      this.sessions.delete(sessionId);
      console.log(`🗑️ Deleted session: ${sessionId}`);
      
      // If we deleted the active session, create a new one
      if (this.activeSessionId === sessionId) {
        this.activeSessionId = null;
        this.createSession();
      }
      
      return true;
    }
    return false;
  }

  // Clean up old sessions
  cleanupOldSessions() {
    const now = new Date();
    const maxAge = 24 * 60 * 60 * 1000; // 24 hours
    
    for (const [id, session] of this.sessions) {
      const age = now - new Date(session.lastActivity);
      if (age > maxAge) {
        console.log(`🧹 Cleaning up old session: ${id}`);
        this.deleteSession(id);
      }
    }

    // Limit number of sessions in memory
    if (this.sessions.size > this.maxSessions) {
      const sortedSessions = this.listSessions();
      const sessionsToDelete = sortedSessions.slice(this.maxSessions);
      
      sessionsToDelete.forEach(session => {
        this.deleteSession(session.id);
      });
    }
  }

  // Export session data
  exportSession(sessionId = null) {
    const targetSessionId = sessionId || this.activeSessionId;
    if (!targetSessionId || !this.sessions.has(targetSessionId)) {
      return null;
    }

    const session = this.sessions.get(targetSessionId);
    return {
      ...session,
      entities: Object.fromEntries(session.entities),
      exportDate: new Date().toISOString()
    };
  }

  // Import session data
  importSession(sessionData) {
    try {
      const sessionId = sessionData.id || `imported_${Date.now()}`;
      
      this.sessions.set(sessionId, {
        ...sessionData,
        entities: new Map(Object.entries(sessionData.entities || {})),
        importedAt: new Date().toISOString()
      });

      console.log(`📥 Imported session: ${sessionId}`);
      return sessionId;
    } catch (error) {
      console.error("❌ Error importing session:", error);
      return null;
    }
  }

  // Get conversation insights
  getConversationInsights(sessionId = null) {
    const targetSessionId = sessionId || this.activeSessionId;
    if (!targetSessionId || !this.sessions.has(targetSessionId)) {
      return null;
    }

    const session = this.sessions.get(targetSessionId);
    const insights = {
      sessionId: targetSessionId,
      totalMessages: session.messageCount,
      totalQueries: session.queries.length,
      averageQueryResults: 0,
      mostActiveTime: null,
      commonTopics: [],
      queryEfficiency: 0
    };

    // Calculate average query results
    if (session.queries.length > 0) {
      const totalResults = session.queries.reduce((sum, q) => sum + q.results, 0);
      insights.averageQueryResults = Math.round(totalResults / session.queries.length);
    }

    // Calculate query efficiency (queries per message)
    if (session.messageCount > 0) {
      insights.queryEfficiency = Math.round((session.queries.length / session.messageCount) * 100);
    }

    // Extract common topics from messages
    const topics = new Map();
    if (session.messages) {
      session.messages.forEach(msg => {
        const words = msg.content.toLowerCase().split(/\s+/);
        words.forEach(word => {
          if (word.length > 4 && !['what', 'when', 'where', 'which', 'whose', 'about', 'from', 'with', 'have', 'were', 'they', 'them', 'their'].includes(word)) {
            topics.set(word, (topics.get(word) || 0) + 1);
          }
        });
      });
    }

    insights.commonTopics = Array.from(topics.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([topic, count]) => ({ topic, count }));

    return insights;
  }

  // Reset all sessions
  resetAllSessions() {
    this.sessions.clear();
    this.activeSessionId = null;
    console.log("🔄 Reset all conversation sessions");
  }
}

// Create a global conversation manager instance
const conversationManagerInstance = new ConversationManager();

// Auto-cleanup every hour
setInterval(() => {
  conversationManagerInstance.cleanupOldSessions();
}, 60 * 60 * 1000);

// Export both the class and the instance
export { conversationManagerInstance as conversationManager };

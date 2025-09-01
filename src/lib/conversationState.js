// Conversation State Management System
// This system maintains context, entities, and conversation history for intelligent AI responses

export class ConversationState {
  constructor() {
    this.messages = []; // Recent conversation exchanges
    this.entities = new Map(); // Track entities mentioned (tables, columns, values)
    this.lastQuery = null; // Last executed SQL query
    this.lastQueryResults = null; // Results from last query
    this.lastQueryPurpose = null; // What the last query was about
    this.conversationContext = null; // Current conversation topic
    this.maxHistoryLength = 10; // Maximum conversation history to keep
    this.queryCache = new Map(); // Cache recent query results
  }

  // Add a new message to conversation history
  addMessage(role, content, metadata = {}) {
    const message = {
      role, // 'user' or 'assistant'
      content,
      timestamp: new Date().toISOString(),
      metadata
    };

    this.messages.push(message);
    
    // Keep only recent messages to prevent memory bloat
    if (this.messages.length > this.maxHistoryLength) {
      this.messages = this.messages.slice(-this.maxHistoryLength);
    }
  }

  // Update conversation context based on new information
  updateContext(newContext) {
    this.conversationContext = newContext;
  }

  // Track entities mentioned in conversation
  trackEntity(entityType, entityName, entityValue = null, metadata = {}) {
    if (!this.entities.has(entityType)) {
      this.entities.set(entityType, new Map());
    }
    
    const typeEntities = this.entities.get(entityType);
    typeEntities.set(entityName, {
      value: entityValue,
      firstMentioned: metadata.firstMentioned || new Date().toISOString(),
      lastMentioned: new Date().toISOString(),
      mentionCount: (typeEntities.get(entityName)?.mentionCount || 0) + 1,
      ...metadata
    });
  }

  // Store query information
  storeQuery(sqlQuery, purpose, results = null) {
    this.lastQuery = sqlQuery;
    this.lastQueryPurpose = purpose;
    this.lastQueryResults = results;
    
    // Cache query results for potential reuse
    if (results) {
      const cacheKey = this.generateCacheKey(sqlQuery);
      this.queryCache.set(cacheKey, {
        results,
        timestamp: new Date().toISOString(),
        purpose
      });
    }
  }

  // Generate cache key for query
  generateCacheKey(sqlQuery) {
    // Simple hash for now - could be improved with proper hashing
    return sqlQuery.replace(/\s+/g, ' ').trim().toLowerCase();
  }

  // Check if we can answer from context without new query
  canAnswerFromContext(userQuestion) {
    // Check if question is about entities we've discussed
    const questionLower = userQuestion.toLowerCase();
    
    // Check for follow-up questions about last query
    if (this.lastQueryPurpose && this.lastQueryResults) {
      if (questionLower.includes('name') && this.lastQueryPurpose.includes('count')) {
        return true; // Asking for names after getting count
      }
      if (questionLower.includes('detail') || questionLower.includes('more')) {
        return true; // Asking for more details
      }
    }

    // Check if question references tracked entities
    for (const [entityType, entities] of this.entities) {
      for (const [entityName] of entities) {
        if (questionLower.includes(entityName.toLowerCase())) {
          return true;
        }
      }
    }

    return false;
  }

  // Get relevant context for AI prompt
  getContextForPrompt() {
    const context = {
      recentMessages: this.messages.slice(-6), // Last 6 messages
      entities: Object.fromEntries(
        Array.from(this.entities.entries()).map(([type, entities]) => [
          type,
          Array.from(entities.keys())
        ])
      ),
      lastQuery: this.lastQuery,
      lastQueryPurpose: this.lastQueryPurpose,
      conversationContext: this.conversationContext
    };

    return context;
  }

  // Extract entities from text using simple NLP
  extractEntities(text) {
    const entities = [];
    
    // Simple entity extraction - could be enhanced with proper NLP
    const words = text.toLowerCase().split(/\s+/);
    
    // Look for potential table names, column names, etc.
    const potentialEntities = words.filter(word => 
      word.length > 3 && 
      !['what', 'when', 'where', 'which', 'whose', 'about', 'from', 'with', 'have', 'were', 'they', 'them', 'their'].includes(word)
    );

    return potentialEntities;
  }

  // Clear old cache entries
  cleanupCache() {
    const now = new Date();
    const maxAge = 30 * 60 * 1000; // 30 minutes
    
    for (const [key, value] of this.queryCache.entries()) {
      const age = now - new Date(value.timestamp);
      if (age > maxAge) {
        this.queryCache.delete(key);
      }
    }
  }

  // Get conversation summary for long conversations
  getConversationSummary() {
    if (this.messages.length <= 5) {
      return null; // No need to summarize short conversations
    }

    const summary = {
      totalMessages: this.messages.length,
      mainTopics: this.extractMainTopics(),
      keyEntities: Array.from(this.entities.keys()),
      lastQueryPurpose: this.lastQueryPurpose
    };

    return summary;
  }

  // Extract main topics from conversation
  extractMainTopics() {
    const topics = new Set();
    
    for (const message of this.messages) {
      if (message.role === 'user') {
        const words = message.content.toLowerCase().split(/\s+/);
        const relevantWords = words.filter(word => 
          word.length > 4 && 
          !['what', 'when', 'where', 'which', 'whose', 'about', 'from', 'with', 'have', 'were', 'they', 'them', 'their'].includes(word)
        );
        relevantWords.forEach(word => topics.add(word));
      }
    }

    return Array.from(topics).slice(0, 5); // Top 5 topics
  }

  // Reset conversation state
  reset() {
    this.messages = [];
    this.entities.clear();
    this.lastQuery = null;
    this.lastQueryResults = null;
    this.lastQueryPurpose = null;
    this.conversationContext = null;
    this.queryCache.clear();
  }
}

// Create a global conversation state instance
const conversationStateInstance = new ConversationState();

// Export both the class and the instance
export { conversationStateInstance as conversationState };

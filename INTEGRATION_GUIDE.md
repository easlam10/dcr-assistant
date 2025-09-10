# DCR Assistant Integration Guide

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Set Up Environment Variables

Create a `.env.local` file with:

```env
MONGODB_URI=mongodb://localhost:27017/dcr-assistant
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=kips_erp
DB_PORT=3306
```

### 3. Generate Embeddings

```bash
npm run generate-embeddings
```

### 4. Test the System

```bash
npm run test-embeddings
npm run example
npm run demo-intent
```

## Integration with Existing Next.js App

### 1. Add API Routes

Copy the chat API to your Next.js app:

```bash
cp src/api/chat.js pages/api/chat.js
```

### 2. Update Your Chat Component

```javascript
// Example integration in your React component
const handleSendMessage = async (message) => {
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message,
        conversationId: conversationId,
        conversationHistory: messages,
      }),
    });

    const data = await response.json();

    if (data.success) {
      // Handle the response based on tool used
      if (data.response.toolUsed === "sql") {
        // Handle SQL response
        console.log("SQL Query:", data.response.query);
        console.log("Results:", data.response.results);
        console.log("Natural Response:", data.response.naturalResponse);
      } else {
        // Handle memory/conversational response
        console.log("Response:", data.response.response);
      }
    }
  } catch (error) {
    console.error("Error:", error);
  }
};
```

### 3. Handle Different Response Types

```javascript
const processResponse = (response) => {
  switch (response.toolUsed) {
    case "sql":
      return {
        type: "sql",
        query: response.query,
        results: response.results,
        message: response.naturalResponse,
      };
    case "memory":
      return {
        type: "conversational",
        message: response.response,
      };
    default:
      return {
        type: "error",
        message: "Sorry, I encountered an error.",
      };
  }
};
```

## Key Features

### 1. Intelligent Query Routing

The system automatically decides whether to:

- Use SQL tool for database queries
- Use Memory tool for conversational responses

### 2. Context Awareness

- Maintains conversation history
- Uses previous context for better responses
- Remembers table references across queries

### 3. Vector Search

- Finds relevant tables using semantic similarity
- Uses Qwen2.5-embedding-8b for high-quality embeddings
- Fast and accurate table discovery

## API Reference

### POST /api/chat

Process a user query

**Request:**

```json
{
  "message": "Show me all campuses",
  "conversationId": "optional-uuid",
  "conversationHistory": []
}
```

**Response:**

```json
{
  "success": true,
  "requestId": "uuid",
  "conversationId": "uuid",
  "response": {
    "toolUsed": "sql",
    "query": "SELECT * FROM tbl_campuses",
    "results": [...],
    "naturalResponse": "I found 5 campuses..."
  }
}
```

### GET /api/chat/memory

Get conversation memory

### DELETE /api/chat/memory

Clear conversation memory

### POST /api/chat/search

Search for tables

**Request:**

```json
{
  "query": "student information",
  "limit": 5
}
```

## Troubleshooting

### Common Issues

1. **Model Loading Errors**

   - Ensure you have enough disk space for the model cache
   - Check internet connection for initial model download

2. **Database Connection Errors**

   - Verify MySQL and MongoDB are running
   - Check environment variables

3. **Embedding Generation Errors**
   - Run `npm run test-embeddings` to verify model works
   - Check if table description files exist

### Debug Mode

Set `NODE_ENV=development` for detailed logging.

## Performance Tips

1. **Caching**: The model is cached after first load
2. **Batch Processing**: Process multiple queries in sequence
3. **Memory Management**: Clear conversation memory periodically
4. **Vector Index**: Ensure MongoDB has proper vector indexes

## Security Considerations

1. **SQL Injection**: All queries are parameterized
2. **Input Validation**: Sanitize user inputs
3. **Rate Limiting**: Implement rate limiting for API endpoints
4. **Authentication**: Add authentication to API endpoints

## Monitoring

### Health Check

```bash
curl http://localhost:3000/api/chat/status
```

### Logs

Monitor console logs for:

- Query processing times
- Tool selection decisions
- Error messages
- Performance metrics

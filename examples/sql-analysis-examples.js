// Example usage of the SQL Analysis functionality
// This file demonstrates how to use the enhanced Gemini integration

// Example 1: Direct SQL File Analysis (No Database Required)
async function analyzeSQLFileDirectly() {
  const response = await fetch("/api/sql-analysis", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message:
        "What is the table structure and how many users are in the sample data?",
      sqlFilePath: "Sample-SQL-File-100-Rows.sql",
      mode: "direct",
    }),
  });

  const data = await response.json();
  console.log("Direct Analysis Result:", data.response);
}

// Example 2: SQL Query Generation and Execution (Database Required)
async function executeSQLQuery() {
  const response = await fetch("/api/sql-analysis", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: "Show me all female users with their usernames and names",
      sqlFilePath: "Sample-SQL-File-100-Rows.sql",
      mode: "execute",
    }),
  });

  const data = await response.json();
  console.log("SQL Execution Result:", data.response);
}

// Example 3: Get SQL File Information
async function getSQLFileInfo() {
  const response = await fetch(
    "/api/sql-analysis?file=Sample-SQL-File-100-Rows.sql"
  );
  const data = await response.json();
  console.log("SQL File Info:", data);
}

// Example 4: List Available SQL Files
async function listAvailableFiles() {
  const response = await fetch("/api/sql-analysis");
  const data = await response.json();
  console.log("Available Files:", data.availableFiles);
}

// Example 5: Complex Query Generation
async function complexQueryExample() {
  const response = await fetch("/api/sql-analysis", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message:
        "Generate a query to find the top 10 most common first names and their counts, ordered by frequency",
      sqlFilePath: "Sample-SQL-File-100-Rows.sql",
      mode: "execute",
    }),
  });

  const data = await response.json();
  console.log("Complex Query Result:", data.response);
}

// Example 6: Data Pattern Analysis
async function dataPatternAnalysis() {
  const response = await fetch("/api/sql-analysis", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message:
        "Analyze the gender distribution and find any patterns in username creation",
      sqlFilePath: "Sample-SQL-File-100-Rows.sql",
      mode: "direct",
    }),
  });

  const data = await response.json();
  console.log("Pattern Analysis Result:", data.response);
}

// Example 7: Error Handling - Database Not Connected
async function testErrorHandling() {
  const response = await fetch("/api/sql-analysis", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: "Show me all users",
      sqlFilePath: "Sample-SQL-File-100-Rows.sql",
      mode: "execute", // This will fail if DB is not connected
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    console.log("Error (Expected):", data.error);
    console.log("Suggestion:", data.suggestion);
  }
}

// Example 8: Using the Enhanced Chat API
async function useEnhancedChatAPI() {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: "What can you tell me about the user data in the SQL file?",
      sqlFilePath: "Sample-SQL-File-100-Rows.sql",
      mode: "direct",
    }),
  });

  const data = await response.json();
  console.log("Enhanced Chat Result:", data.response);
}

// Example 9: Batch Processing Multiple Questions
async function batchProcessQuestions() {
  const questions = [
    "How many total users are there?",
    "What is the gender distribution?",
    "Show me users with usernames starting with 'j'",
    "What are the most common last names?",
    "Find all users with status = 1",
  ];

  for (const question of questions) {
    console.log(`\n--- Question: ${question} ---`);

    const response = await fetch("/api/sql-analysis", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: question,
        sqlFilePath: "Sample-SQL-File-100-Rows.sql",
        mode: "direct",
      }),
    });

    const data = await response.json();
    console.log("Answer:", data.response.substring(0, 200) + "...");

    // Add delay to avoid rate limiting
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

// Example 10: Custom SQL File Analysis
async function analyzeCustomSQLFile() {
  const response = await fetch("/api/sql-analysis", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: "Explain the database schema and suggest some useful queries",
      sqlFilePath: "DCR with Data.sql", // Different SQL file
      mode: "direct",
    }),
  });

  const data = await response.json();
  console.log("Custom SQL Analysis:", data.response);
}

// Export all examples for use in other files
export {
  analyzeSQLFileDirectly,
  executeSQLQuery,
  getSQLFileInfo,
  listAvailableFiles,
  complexQueryExample,
  dataPatternAnalysis,
  testErrorHandling,
  useEnhancedChatAPI,
  batchProcessQuestions,
  analyzeCustomSQLFile,
};

// Usage instructions
console.log(`
SQL Analysis Examples Usage:

1. Direct Analysis (No DB Required):
   - analyzeSQLFileDirectly()
   - dataPatternAnalysis()
   - analyzeCustomSQLFile()

2. SQL Execution (DB Required):
   - executeSQLQuery()
   - complexQueryExample()

3. File Information:
   - getSQLFileInfo()
   - listAvailableFiles()

4. Error Handling:
   - testErrorHandling()

5. Enhanced Chat:
   - useEnhancedChatAPI()

6. Batch Processing:
   - batchProcessQuestions()

Note: For SQL execution mode, ensure your database is properly configured in .env file:
- DB_HOST
- DB_USER
- DB_PASSWORD
- DB_NAME
- DB_PORT

For Gemini API, ensure GEMINI_API_KEY is set in your .env file.
`);

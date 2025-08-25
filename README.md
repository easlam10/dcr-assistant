# DCR Assistant - KIPS ERP Database Assistant

A Next.js application that provides an AI-powered interface to query and analyze the KIPS ERP database using natural language.

## Features

- **Natural Language Queries**: Ask questions about your data in plain English
- **AI-Powered SQL Generation**: Automatically generates SQL queries based on your questions
- **Database Integration**: Connects to your local MySQL database
- **Smart Responses**: Provides natural language answers based on query results
- **KIPS ERP Specific**: Designed specifically for the KIPS ERP system structure

## Prerequisites

- Node.js 18+ installed
- MySQL server running locally (XAMPP, WAMP, or standalone)
- Gemini AI API key

## Setup Instructions

### 1. Database Setup

1. **Start your MySQL server** (XAMPP, WAMP, or standalone)
2. **Create the database**:
   ```sql
   CREATE DATABASE kips_erp;
   ```
3. **Import the database structure**:
   - Use the `Selected for DCR.sql` file
   - Import it into your `kips_erp` database

### 2. Environment Configuration

1. **Copy the environment file**:

   ```bash
   cp env.example .env.local
   ```

2. **Update `.env.local` with your configuration**:

   ```env
   # Database Configuration
   DB_HOST=localhost
   DB_USER=root
   DB_PASSWORD=your_password_here
   DB_NAME=kips_erp
   DB_PORT=3306

   # Gemini AI Configuration
   GEMINI_API_KEY=your_gemini_api_key_here
   ```

### 3. Install Dependencies

```bash
npm install
```

### 4. Run the Application

```bash
npm run dev
```

The application will be available at `http://localhost:3000`

## How It Works

1. **User Input**: You type a question in natural language
2. **SQL Generation**: The AI analyzes your question and the database structure to generate a SQL query
3. **Query Execution**: The generated SQL query is executed against your local MySQL database
4. **AI Analysis**: The AI receives the query results and provides a natural language response
5. **User Response**: You get a clear, conversational answer to your question

## Example Queries

- "How many students are enrolled in each program?"
- "What is the total fee collection for this month?"
- "Show me the attendance statistics for last week"
- "Which campuses have the highest enrollment?"
- "What are the fee structures for different programs?"

## Testing Database Connection

Visit `/api/test-db` to test your database connection and see basic database information.

## Troubleshooting

### Database Connection Issues

1. **Check MySQL is running**:

   - For XAMPP: Start Apache and MySQL services
   - For WAMP: Start WAMP services
   - For standalone: Ensure MySQL service is running

2. **Verify database credentials**:

   - Check username/password in `.env.local`
   - Ensure database `kips_erp` exists

3. **Test connection manually**:
   ```bash
   mysql -u root -p -h localhost
   ```

### API Key Issues

1. **Get Gemini API key** from [Google AI Studio](https://makersuite.google.com/app/apikey)
2. **Add to `.env.local`**:
   ```env
   GEMINI_API_KEY=your_actual_api_key_here
   ```

## File Structure

- `src/lib/gemini.js` - AI integration and SQL generation logic
- `src/lib/db.js` - Database connection and query functions
- `src/app/api/chat/route.js` - Chat API endpoint
- `src/components/ChatInterface.js` - Main chat interface
- `Selected for DCR.sql` - Database structure file

## Security Notes

- Never commit your `.env.local` file
- Keep your API keys secure
- The application runs locally and connects to your local database
- No data is sent to external services except for AI processing

## Support

For issues or questions, check the console logs and database connection status at `/api/test-db`.

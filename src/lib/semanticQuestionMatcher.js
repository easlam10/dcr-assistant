/**
 * Semantic Question Matcher using GPT-4o
 * Matches user queries against predefined questions using semantic understanding
 */

import OpenAI from "openai";
import Anthropic from "@anthropic-ai/sdk";
import { MongoClient } from "mongodb";
import dotenv from "dotenv";

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = "dcr-assistant";
const QUESTION_COLLECTION_NAME = "question_embeddings";
const TABLE_COLLECTION_NAME = "table_embeddings";

class SemanticQuestionMatcher {
  constructor(aiModel = "claude-sonnet-4-20250514") {
    this.mongoClient = null;
    this.openaiClient = null;
    this.claudeClient = null;
    this.aiModel = aiModel; // "gpt-4o" or "claude-sonnet-4-20250514"
  }

  /**
   * Initialize the semantic question matcher
   */
  async initialize() {
    try {
      console.log("🚀 Initializing Semantic Question Matcher...");

      // Connect to MongoDB
      this.mongoClient = new MongoClient(MONGODB_URI);
      await this.mongoClient.connect();

      // Initialize AI clients based on selected model
      if (this.aiModel === "gpt-4o") {
        if (!process.env.GPT_API_KEY) {
          throw new Error("GPT_API_KEY is required for GPT-4o model");
        }
        this.openaiClient = new OpenAI({
          apiKey: process.env.GPT_API_KEY,
        });
        console.log("✅ OpenAI client initialized for GPT-4o");
      } else if (this.aiModel === "claude-sonnet-4-20250514") {
        if (!process.env.CLAUDE_API_KEY) {
          throw new Error("CLAUDE_API_KEY is required for Claude model");
        }
        this.claudeClient = new Anthropic({
          apiKey: process.env.CLAUDE_API_KEY,
        });
        console.log("✅ Claude client initialized for Claude Sonnet 4");
      } else {
        throw new Error(
          `Unsupported AI model: ${this.aiModel}. Supported models: gpt-4o, claude-sonnet-4-20250514`
        );
      }

      console.log("✅ Semantic Question Matcher initialized successfully");
    } catch (error) {
      console.error(
        "❌ Failed to initialize Semantic Question Matcher:",
        error.message
      );
      throw error;
    }
  }

  /**
   * Get all predefined questions from MongoDB
   */
  async getPredefinedQuestions() {
    try {
      const db = this.mongoClient.db(DB_NAME);
      const collection = db.collection(QUESTION_COLLECTION_NAME);
      const questions = await collection.find({}).toArray();

      console.log(`📊 Retrieved ${questions.length} predefined questions`);
      return questions;
    } catch (error) {
      console.error("❌ Failed to get predefined questions:", error.message);
      return [];
    }
  }

  /**
   * Match user query against predefined questions using semantic understanding
   */
  async matchQuestion(userQuery) {
    try {
      console.log("🔍 Performing semantic question matching...");

      // Get predefined questions
      const predefinedQuestions = await this.getPredefinedQuestions();

      if (predefinedQuestions.length === 0) {
        return {
          primary_match: null,
          secondary_matches: [],
          question_type: "out_of_scope",
          requires_schema_analysis: true,
          accuracy_warning: "No predefined questions found in database",
        };
      }

      // Prepare questions for AI analysis
      const questionsForAI = predefinedQuestions.map((q) => ({
        question_id: q.questionId,
        question: q.question,
        description: q.description,
        tables: q.tables,
        sql_hint: q.sqlHint,
      }));

      const prompt = `You are an expert question classification system for an educational institution's database query system.
Your task: Understand the SEMANTIC INTENT behind user questions and match them against predefined questions stored in the database.

## SEMANTIC UNDERSTANDING GUIDELINES:
### INTENT MAPPING - Recognize these as equivalent meanings:
**Attendance Concepts:**
- "attendance rate" = "how many showed up" = "presence percentage" = "who came today"
- "present" = "here" = "showed up" = "attended" = "came"
- "absent" = "missing" = "not here" = "didn't come"
**Personnel Terms:**
- "students" = "pupils" = "learners" = "kids" = "enrollees"
- "faculty" = "teachers" = "staff" = "instructors" = "educators"
- "management" = "administration" = "admin staff" = "leadership"
**Temporal References:**
- "today" = "now" = "currently" = "this day" = specific date mentioned
- "yesterday" = "previous day" = "last day"
**Quantitative Intent:**
- "how many" = "count of" = "number of" = "total"
- "rate" = "percentage" = "ratio"

## PREDEFINED QUESTIONS DATABASE:
${JSON.stringify(questionsForAI, null, 2)}

## USER QUESTION:
"${userQuery}"

## ANALYSIS APPROACH:
1. Identify the core intent(s) behind the user question
2. If multiple intents detected, find the best match for each part
3. Match against database questions using semantic similarity
4. Determine confidence based on intent alignment

## RESPONSE FORMAT (JSON only):
{
    "primary_match": {
        "question_id": "Q001",
        "confidence": 95,
        "reasoning": "explanation of semantic similarity"
    },
    "secondary_matches": [
        {
            "question_id": "Q008",
            "confidence": 75,
            "reasoning": "why this had lower confidence"
        }
    ],
    "question_type": "exact_match|parameter_variation|combined_query|mixed_query|out_of_scope",
    "requires_schema_analysis": false,
    "accuracy_warning": null
}

## CONFIDENCE SCORING RULES:
- **95-100%**: Perfect semantic match (same intent, same/equivalent wording)
- **85-94%**: Strong semantic match with variations (same intent, different parameters)
- **70-84%**: Partial semantic match (related concept, requires interpretation)
- **50-69%**: Weak semantic relationship (loosely related, needs schema analysis)
- **Below 50%**: No clear relationship (out of scope)

## QUESTION TYPE DEFINITIONS:
- **exact_match**: Single question with 95%+ confidence match
- **parameter_variation**: Single question with 70-94% confidence (same intent, different parameters like time/scope)
- **combined_query**: Multiple intents, ALL matching different question_ids with 70%+ confidence
- **mixed_query**: Multiple intents, SOME match database questions, SOME require schema analysis
- **out_of_scope**: No meaningful match found (all matches below 70%)

## DECISION LOGIC:
1. If single intent + 95%+ confidence → exact_match
2. If single intent + 70-94% confidence → parameter_variation
3. If multiple intents + ALL match database → combined_query
4. If multiple intents + SOME match database → mixed_query
5. If no intent matches 70%+ → out_of_scope

## SCHEMA ANALYSIS & ACCURACY WARNINGS:
**Set requires_schema_analysis = true when:**
- Primary match confidence is below 70%
- Part of user question has no good match in database
- Question involves concepts not covered in predefined questions

**Set accuracy_warning when:**
- requires_schema_analysis = true
- User should know results may be unreliable
- Provide brief explanation of the limitation

## EXAMPLES:
**Perfect Match:**
User: "total enrollment today" → Q001 (confidence: 98)
Response: exact_match, no schema analysis needed

**Parameter Variation:**
User: "enrollment yesterday" → Q001 (confidence: 87)
Response: parameter_variation, same logic different date

**Combined Intent:**
User: "faculty attendance and new enrollments" → Q008 + Q003
Response: combined_query, both high confidence

**Mixed Query (Partial Unknown):**
User: "attendance rate and teacher popularity" → Q002 + unknown
Response: mixed_query, requires_schema_analysis = true

**Complete Unknown:**
User: "weather forecast" → no match
Response: out_of_scope, cannot process

## CRITICAL INSTRUCTIONS:
- Focus on INTENT not exact words
- Return question_id for matched database questions
- Be precise with confidence scores
- Use clear question_type for proper routing logic
- Flag when schema analysis needed
- Provide clear accuracy warnings when results may be unreliable

Respond with ONLY the JSON object, no explanations or formatting.`;

      // Use the selected AI model
      let response;
      if (this.aiModel === "gpt-4o") {
        response = await this.getOpenAIResponse(prompt);
      } else if (this.aiModel === "claude-sonnet-4-20250514") {
        response = await this.getClaudeResponse(prompt);
      } else {
        throw new Error(`Unsupported AI model: ${this.aiModel}`);
      }

      // Parse JSON response
      const matchResult = this.parseAIResponse(response);

      // Log AI response format for every question
      console.log("🤖 AI Response Format for Semantic Matching:");
      console.log(JSON.stringify(matchResult, null, 2));

      console.log(
        `🎯 Semantic matching completed: ${matchResult.question_type}`
      );
      if (matchResult.primary_match) {
        console.log(
          `   Primary match: ${matchResult.primary_match.question_id} (${matchResult.primary_match.confidence}%)`
        );
      }

      return matchResult;
    } catch (error) {
      console.error("❌ Error in semantic question matching:", error.message);
      return {
        primary_match: null,
        secondary_matches: [],
        question_type: "out_of_scope",
        requires_schema_analysis: true,
        accuracy_warning: `Matching failed: ${error.message}`,
      };
    }
  }

  /**
   * Get response from OpenAI
   */
  async getOpenAIResponse(prompt) {
    const completion = await this.openaiClient.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content:
            "You are an expert question classification system. Always respond with only valid JSON matching the specified format.",
        },
        {
          role: "user",
          content: prompt,
        },
      ],
      temperature: 0.1,
      max_tokens: 2000,
    });

    return completion.choices[0].message.content;
  }

  /**
   * Get response from Claude (fallback)
   */
  async getClaudeResponse(prompt) {
    const message = await this.claudeClient.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 2000,
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
    });

    return message.content[0].text;
  }

  /**
   * Parse AI response and extract JSON
   */
  parseAIResponse(response) {
    try {
      // Clean the response
      let cleanResponse = response.trim();

      // Remove markdown formatting if present
      if (cleanResponse.includes("```json")) {
        cleanResponse = cleanResponse
          .replace(/```json\s*/, "")
          .replace(/```\s*$/, "");
      }
      if (cleanResponse.includes("```")) {
        cleanResponse = cleanResponse
          .replace(/```\s*/, "")
          .replace(/```\s*$/, "");
      }

      // Find JSON object in the response
      const jsonMatch = cleanResponse.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        cleanResponse = jsonMatch[0];
      }

      return JSON.parse(cleanResponse);
    } catch (error) {
      console.error("❌ Failed to parse AI response:", error.message);
      console.error("❌ Raw response:", response);

      // Return fallback response
      return {
        primary_match: null,
        secondary_matches: [],
        question_type: "out_of_scope",
        requires_schema_analysis: true,
        accuracy_warning: "Failed to parse AI response",
      };
    }
  }

  /**
   * Get table data for matched question
   */
  async getTableDataForQuestion(questionId, tables) {
    try {
      console.log(`📊 Getting table data for question ${questionId}...`);

      const db = this.mongoClient.db(DB_NAME);
      const collection = db.collection(TABLE_COLLECTION_NAME);

      const tableData = await collection
        .find({
          tableName: { $in: tables },
        })
        .toArray();

      // Format table data for prompt
      const formattedTables = tableData.map((table) => ({
        tableName: table.tableName,
        description: table.description,
        schema: table.schema,
        sqlHints: table.sqlHints || [],
        sampleData: table.sampleData || [],
      }));

      console.log(`✅ Retrieved data for ${formattedTables.length} tables`);
      return formattedTables;
    } catch (error) {
      console.error("❌ Failed to get table data:", error.message);
      return [];
    }
  }

  /**
   * Close connections
   */
  async close() {
    try {
      if (this.mongoClient) {
        await this.mongoClient.close();
        console.log("🔌 MongoDB connection closed");
      }
    } catch (error) {
      console.error("❌ Error closing connections:", error.message);
    }
  }
}

export default SemanticQuestionMatcher;

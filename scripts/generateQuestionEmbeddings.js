/**
 * Script to generate embeddings for predefined DCR questions
 * Creates a knowledge base with hardcoded information about how to answer each question
 * Uses Gemini embedding-001 model for vector generation
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { MongoClient } from "mongodb";
import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";

console.log("🚀 Starting DCR Question Embeddings Generation...");

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// MongoDB connection
const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = "dcr-assistant";
const COLLECTION_NAME = "question_embeddings";

// Embedding model configuration
const MODEL_NAME = "embedding-001";
const EMBEDDING_DIMENSION = 768;

// DCR Questions Knowledge Base
const DCR_QUESTIONS_KNOWLEDGE = {
  1: {
    question:
      "What is the total student enrollment for today or in a particular session?",
    tables: ["tbl_applicants"],
    description:
      "Student enrollment data is stored in tbl_applicants where a_doa is the candidate registration date and a_session_id is the session of that enrollment registration.",
    sql_hint:
      "Use tbl_applicants with a_doa for date filtering and a_session_id for session filtering",
  },
  2: {
    question:
      "How many students are present today, and what is the attendance rate (percentage)?",
    tables: ["tbl_attendance_students"],
    description:
      "Student attendance is tracked in tbl_attendance_students where att_datetime is the time of attendance and att_status shows if student is absent (A) or Present (P).",
    sql_hint:
      "Use tbl_attendance_students with att_datetime for date filtering and att_status='P' for present students",
  },
  3: {
    question:
      "Are there any significant deviations in attendance compared to the average for the last month?",
    tables: ["tbl_attendance_students"],
    description:
      "Student attendance deviations can be calculated from tbl_attendance_students where att_datetime is the time of attendance and att_status shows if student is absent (A) or Present (P).",
    sql_hint:
      "Compare current attendance with historical data from tbl_attendance_students using att_datetime and att_status",
  },
  4: {
    question: "How many new student enrollments (if any) occurred today?",
    tables: ["tbl_applicants"],
    description:
      "New student enrollments are recorded in tbl_applicants where a_doa shows the time of application.",
    sql_hint: "Use tbl_applicants with a_doa filtered for today's date",
  },
  5: {
    question: "What's the last Roll no allotted?",
    tables: ["tbl_applicants"],
    description: "Roll numbers are stored in tbl_applicants table.",
    sql_hint: "Find the maximum roll number from tbl_applicants",
  },
  6: {
    question:
      "What's the actual number of paid students today in comparison to last month (or a previous reporting period)?",
    tables: ["tbl_applicants", "tbl_fee_collection"],
    description:
      "Paid students information can be found by joining tbl_applicants with tbl_fee_collection based on payment status.",
    sql_hint:
      "Join tbl_applicants with tbl_fee_collection to find paid students",
  },
  7: {
    question:
      "How many new admissions occurred today/this period, and how does this trend compare to our targets or previous periods?",
    tables: ["tbl_applicants"],
    description:
      "New admissions are tracked in tbl_applicants where a_doa shows the application date.",
    sql_hint: "Use tbl_applicants with a_doa for date range comparisons",
  },
  8: {
    question:
      "What is the number of actual paid students and how does this relate to the total enrollment?",
    tables: ["tbl_applicants", "tbl_fee_collection"],
    description:
      "Compare paid students from tbl_fee_collection with total enrollment from tbl_applicants.",
    sql_hint:
      "Join tbl_applicants with tbl_fee_collection to calculate paid vs total ratio",
  },
  9: {
    question:
      "What is the number of active students in a particular class or session, and how does this relate to the total student capacity in that class or session?",
    tables: ["tbl_applicants", "tbl_sections"],
    description:
      "Active students are in tbl_applicants and class capacity information is in tbl_sections.",
    sql_hint:
      "Join tbl_applicants with tbl_sections to compare active students vs capacity",
  },
  10: {
    question: "What's the current count of unpaid students?",
    tables: ["tbl_applicants", "tbl_fee_collection"],
    description:
      "Unpaid students can be found by comparing tbl_applicants with tbl_fee_collection to find students without payment records.",
    sql_hint:
      "Find students in tbl_applicants who don't have corresponding records in tbl_fee_collection",
  },
  11: {
    question: "What is the reason for the absence of students?",
    tables: ["tbl_attendance_students"],
    description:
      "Student absence reasons are recorded in tbl_attendance_students table.",
    sql_hint: "Query tbl_attendance_students for absence records and reasons",
  },
  12: {
    question: "What is number of faculty in a particular campus?",
    tables: ["tbl_campuses", "tbl_staff"],
    description:
      "Faculty count by campus requires joining tbl_campuses with tbl_staff where s_category_id=2 shows faculty staff.",
    sql_hint:
      "Join tbl_campuses with tbl_staff where s_category_id=2 and group by campus",
  },
  13: {
    question:
      "What is the overall faculty attendance rate for today? (e.g., number of present teachers divided by total faculty)",
    tables: ["tbl_attendance_staff", "tbl_staff"],
    description:
      "Faculty attendance is in tbl_attendance_staff where att_sta_dt_in shows attendance punched in. Total faculty is in tbl_staff where s_category_id=2 shows faculty staff.",
    sql_hint:
      "Calculate attendance rate from tbl_attendance_staff vs total faculty from tbl_staff where s_category_id=2",
  },
  14: {
    question:
      "How many teachers were absent today, and how does this compare to the average daily absence rate for the current month or last month?",
    tables: ["tbl_attendance_staff", "tbl_staff"],
    description:
      "Teacher absences are tracked in tbl_attendance_staff connected by att_sta_s_no. Active teachers are in tbl_staff where s_status=1 shows active staff and s_category_id=2 shows teachers.",
    sql_hint:
      "Query tbl_attendance_staff for absences and compare with historical data from tbl_staff",
  },
  15: {
    question:
      "Are there any teachers consistently arriving late (based on 'Time In') or leaving early (based on 'Time Out') without official approval?",
    tables: ["tbl_attendance_staff"],
    description:
      "Teacher time tracking is in tbl_attendance_staff with time in and time out records.",
    sql_hint:
      "Analyze att_sta_dt_in and att_sta_dt_out in tbl_attendance_staff for patterns",
  },
  16: {
    question: "How many teachers had 'Leave' versus 'Absent' status today?",
    tables: ["tbl_attendance_staff"],
    description:
      "Teacher leave and absence status is recorded in tbl_attendance_staff.",
    sql_hint: "Query tbl_attendance_staff for leave vs absent status counts",
  },
  17: {
    question: "How many tests were conducted today across all subjects?",
    tables: ["tbl_test_students"],
    description: "Test information is stored in tbl_test_students table.",
    sql_hint: "Count tests from tbl_test_students filtered by today's date",
  },
  18: {
    question:
      "For each test conducted, what was the 'Students Appeared' count compared to 'Total Students' enrolled in that subject/class? What is the overall student appearance rate for tests today?",
    tables: ["tbl_test_students"],
    description:
      "Test attendance data is in tbl_test_students with students appeared and total students information.",
    sql_hint: "Calculate appearance rate from tbl_test_students data",
  },
  19: {
    question:
      "Are there any subjects or teachers where the 'Students Appeared' rate is significantly lower than 'Total Students'?",
    tables: ["tbl_test_students", "tbl_subjects"],
    description:
      "Test appearance rates are in tbl_test_students and subject information is in tbl_subjects.",
    sql_hint:
      "Join tbl_test_students with tbl_subjects to analyze appearance rates by subject",
  },
  20: {
    question:
      "What is the expected turnaround time for grading and returning these tests? And what is the actual 'Return Status' for tests conducted in previous days",
    tables: ["tbl_test_return"],
    description:
      "Test return status and turnaround times are tracked in tbl_test_return table.",
    sql_hint:
      "Query tbl_test_return for return status and calculate turnaround times",
  },
  21: {
    question:
      "What is the number of management employees in a particular campus?",
    tables: ["tbl_staff", "tbl_campuses"],
    description:
      "Management employees are in tbl_staff and tbl_campus where s_category_id=1 shows management employees.",
    sql_hint:
      "Join tbl_staff with tbl_campuses where s_category_id=1 and group by campus",
  },
  22: {
    question:
      "Are all critical management positions (e.g., Principal, Accounts Officer, Security guard) present today, or are there any high-impact absences that need immediate cover or oversight?",
    tables: ["tbl_attendance_staff", "tbl_staff", "tbl_designations"],
    description:
      "Management attendance is in tbl_attendance_staff and tbl_staff where s_desig_id from tbl_staff shows designation id connected from tbl_designations.",
    sql_hint:
      "Join tbl_attendance_staff with tbl_staff and tbl_designations to check critical position attendance",
  },
  24: {
    question:
      "For any staff member marked 'Absent' or 'Leave,' is a valid reason recorded, and has appropriate coverage or delegation of duties been arranged?",
    tables: ["tbl_attendance_staff", "tbl_staff"],
    description:
      "Staff absence and leave records are in tbl_attendance_staff and staff information in tbl_staff.",
    sql_hint:
      "Query tbl_attendance_staff for absent/leave records and check for valid reasons",
  },
  25: {
    question:
      "Are there any instances of significant tardiness ('Time In') or early departures ('Time Out') among the team that could disrupt daily operations, and how are these being addressed?",
    tables: ["tbl_attendance_staff", "tbl_staff"],
    description:
      "Staff time tracking is in tbl_attendance_staff with time in and time out records.",
    sql_hint:
      "Analyze tbl_attendance_staff for tardiness patterns and early departures",
  },
  26: {
    question:
      "Are there any recurring attendance issues (e.g., specific individuals with frequent short-term absences) that require direct communication or HR intervention?",
    tables: ["tbl_attendance_staff", "tbl_staff"],
    description:
      "Recurring attendance issues can be identified from tbl_attendance_staff patterns.",
    sql_hint:
      "Analyze tbl_attendance_staff for recurring absence patterns by staff member",
  },
  27: {
    question:
      "What is the overall number of Employees or HR strength of a particular campus?",
    tables: ["tbl_staff"],
    description:
      "Total employees are in tbl_staff where tbl_directorate_id=4 shows HR strength and all staff shows total employees.",
    sql_hint: "Query tbl_staff for total employees and HR strength by campus",
  },
};

/**
 * Initialize MongoDB connection
 */
async function connectToMongoDB() {
  try {
    console.log("🔌 Attempting to connect to MongoDB...");
    const client = new MongoClient(MONGODB_URI);
    await client.connect();
    console.log("✅ Connected to MongoDB");
    return client;
  } catch (error) {
    console.error("❌ Failed to connect to MongoDB:", error.message);
    throw error;
  }
}

/**
 * Initialize the Gemini AI client for embeddings
 */
async function initializeEmbeddingPipeline() {
  try {
    console.log("🚀 Initializing Gemini AI for question embeddings...");

    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is required in environment variables");
    }

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    console.log("✅ Gemini AI client initialized successfully");
    return genAI;
  } catch (error) {
    console.error("❌ Failed to initialize Gemini AI client:", error.message);
    throw error;
  }
}

/**
 * Generate embedding for a text using Gemini AI
 */
async function generateEmbedding(genAI, text) {
  try {
    const model = genAI.getGenerativeModel({ model: "embedding-001" });
    const result = await model.embedContent(text);
    const embedding = result.embedding.values;
    return Array.from(embedding);
  } catch (error) {
    console.error("❌ Failed to generate embedding:", error.message);
    throw error;
  }
}

/**
 * Process DCR questions and generate embeddings
 */
async function processDCRQuestions(genAI, mongoClient) {
  const db = mongoClient.db(DB_NAME);
  const collection = db.collection(COLLECTION_NAME);

  // Clear existing question embeddings
  await collection.deleteMany({});
  console.log("🗑️ Cleared existing question embeddings");

  const questionEmbeddings = [];

  for (const [questionId, questionData] of Object.entries(
    DCR_QUESTIONS_KNOWLEDGE
  )) {
    try {
      console.log(
        `🔍 Processing Question ${questionId}: ${questionData.question.substring(
          0,
          50
        )}...`
      );

      // Generate embedding for the question text
      const embedding = await generateEmbedding(genAI, questionData.question);

      // Create document for MongoDB
      const document = {
        questionId: questionId,
        question: questionData.question,
        tables: questionData.tables,
        description: questionData.description,
        sqlHint: questionData.sql_hint,
        embedding: embedding,
        metadata: {
          embeddingDimension: EMBEDDING_DIMENSION,
          model: MODEL_NAME,
          createdAt: new Date(),
          questionLength: questionData.question.length,
          tableCount: questionData.tables.length,
        },
      };

      questionEmbeddings.push(document);
      console.log(
        `✅ Generated embedding for Question ${questionId} (${embedding.length} dimensions)`
      );
    } catch (error) {
      console.error(
        `❌ Failed to process Question ${questionId}:`,
        error.message
      );
    }
  }

  // Insert all question embeddings into MongoDB
  if (questionEmbeddings.length > 0) {
    try {
      const result = await collection.insertMany(questionEmbeddings);
      console.log(
        `💾 Successfully stored ${result.insertedCount} question embeddings in MongoDB`
      );
    } catch (error) {
      console.error(
        "❌ Failed to store question embeddings in MongoDB:",
        error.message
      );
      throw error;
    }
  }

  return questionEmbeddings;
}

/**
 * Test question similarity search
 */
async function testQuestionSearch(client) {
  try {
    const db = client.db(DB_NAME);
    const collection = db.collection(COLLECTION_NAME);

    const sampleDoc = await collection.findOne({});
    if (!sampleDoc) {
      console.log("⚠️ No question embeddings found to test with");
      return;
    }

    console.log("🧪 Testing question similarity search...");

    // Test with a sample query
    const testQuery = "How many students are present today?";
    const testGenAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const testEmbedding = await generateEmbedding(testGenAI, testQuery);

    // Find similar questions using cosine similarity
    const allQuestions = await collection.find({}).toArray();
    const similarities = allQuestions.map((question) => {
      const similarity = cosineSimilarity(testEmbedding, question.embedding);
      return {
        questionId: question.questionId,
        question: question.question,
        similarity: similarity,
      };
    });

    // Sort by similarity
    similarities.sort((a, b) => b.similarity - a.similarity);

    console.log(`🔍 Top 3 most similar questions for "${testQuery}":`);
    similarities.slice(0, 3).forEach((item, index) => {
      console.log(
        `${index + 1}. Q${item.questionId}: ${item.question.substring(
          0,
          60
        )}... (similarity: ${item.similarity.toFixed(4)})`
      );
    });
  } catch (error) {
    console.error("❌ Question search test failed:", error.message);
  }
}

/**
 * Calculate cosine similarity between two vectors
 */
function cosineSimilarity(vecA, vecB) {
  if (vecA.length !== vecB.length) {
    throw new Error("Vectors must have the same length");
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }

  normA = Math.sqrt(normA);
  normB = Math.sqrt(normB);

  if (normA === 0 || normB === 0) {
    return 0;
  }

  return dotProduct / (normA * normB);
}

/**
 * Main function
 */
async function main() {
  let mongoClient;

  try {
    console.log("🚀 Starting DCR Question Embeddings Generation...");

    // Connect to MongoDB
    mongoClient = await connectToMongoDB();

    // Initialize Gemini AI client
    const genAI = await initializeEmbeddingPipeline();

    // Process DCR questions
    await processDCRQuestions(genAI, mongoClient);

    // Test question search
    await testQuestionSearch(mongoClient);

    console.log(
      "✅ DCR Question Embeddings Generation completed successfully!"
    );
  } catch (error) {
    console.error("❌ Script failed:", error.message);
    process.exit(1);
  } finally {
    if (mongoClient) {
      await mongoClient.close();
      console.log("🔌 MongoDB connection closed");
    }
  }
}

// Run the script
main().catch((error) => {
  console.error("❌ Unhandled error in main:", error);
  process.exit(1);
});

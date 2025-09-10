/**
 * Script to generate text embeddings for table descriptions
 * Uses the @xenova/transformers library for local embedding generation
 * Stores embeddings in MongoDB for vector similarity search
 * Also extracts and stores actual database schema information
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { MongoClient } from "mongodb";
import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";
import mysql from "mysql2/promise";

console.log("🚀 Script started - Loading environment variables...");

// Load environment variables
dotenv.config();

console.log("✅ Environment variables loaded");
console.log("📊 MONGODB_URI exists:", !!process.env.MONGODB_URI);
console.log(
  "📊 MySQL connection details exist:",
  !!(process.env.DB_HOST && process.env.DB_USER && process.env.DB_NAME)
);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log("📁 Script directory:", __dirname);

// MongoDB connection
const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = "dcr-assistant";
const COLLECTION_NAME = "table_embeddings";

// MySQL connection for schema extraction
const MYSQL_CONFIG = {
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "kips_erp",
  port: process.env.DB_PORT || 3306,
};

// Embedding model configuration
const MODEL_NAME = "embedding-001"; // Gemini embedding model
const EMBEDDING_DIMENSION = 768; // Gemini embeddings have 768 dimensions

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
 * Initialize MySQL connection
 */
async function connectToMySQL() {
  try {
    console.log("🔌 Attempting to connect to MySQL...");
    const connection = await mysql.createConnection(MYSQL_CONFIG);
    console.log("✅ Connected to MySQL");
    return connection;
  } catch (error) {
    console.error("❌ Failed to connect to MySQL:", error.message);
    throw error;
  }
}

/**
 * Extract actual database schema for a table
 */
async function extractTableSchema(connection, tableName) {
  try {
    // Get table structure
    const [columns] = await connection.execute(`DESCRIBE ${tableName}`);

    // Get table indexes
    const [indexes] = await connection.execute(`SHOW INDEX FROM ${tableName}`);

    // Get table constraints
    const [constraints] = await connection.execute(
      `
      SELECT 
        CONSTRAINT_NAME,
        COLUMN_NAME,
        REFERENCED_TABLE_NAME,
        REFERENCED_COLUMN_NAME
      FROM information_schema.KEY_COLUMN_USAGE 
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
    `,
      [MYSQL_CONFIG.database, tableName]
    );

    // Get sample data for better understanding
    const [sampleData] = await connection.execute(
      `SELECT * FROM ${tableName} LIMIT 5`
    );

    return {
      columns: columns.map((col) => ({
        name: col.Field,
        type: col.Type,
        null: col.Null,
        key: col.Key,
        default: col.Default,
        extra: col.Extra,
      })),
      indexes: indexes.map((idx) => ({
        name: idx.Key_name,
        column: idx.Column_name,
        unique: idx.Non_unique === 0,
      })),
      constraints: constraints.filter((c) => c.REFERENCED_TABLE_NAME),
      sampleData: sampleData,
      rowCount: await getTableRowCount(connection, tableName),
    };
  } catch (error) {
    console.error(
      `❌ Failed to extract schema for ${tableName}:`,
      error.message
    );
    return null;
  }
}

/**
 * Get table row count
 */
async function getTableRowCount(connection, tableName) {
  try {
    const [result] = await connection.execute(
      `SELECT COUNT(*) as count FROM ${tableName}`
    );
    return result[0].count;
  } catch (error) {
    return 0;
  }
}

/**
 * Initialize the Gemini AI client for embeddings
 */
async function initializeEmbeddingPipeline() {
  try {
    console.log("🚀 Initializing Gemini AI for embeddings...");

    // Check if API key is available
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is required in environment variables");
    }

    // Initialize Gemini AI client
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
    // Get the embedding model
    const model = genAI.getGenerativeModel({ model: "embedding-001" });

    // Generate embedding
    const result = await model.embedContent(text);
    const embedding = result.embedding.values;

    return Array.from(embedding);
  } catch (error) {
    console.error("❌ Failed to generate embedding:", error.message);
    throw error;
  }
}

/**
 * Read table description files and separate description from schema
 */
function readTableDescriptions() {
  const descriptionsDir = path.join(__dirname, "../tableDescriptions");
  console.log("📁 Reading from directory:", descriptionsDir);

  const files = fs.readdirSync(descriptionsDir);
  console.log("📚 Found files:", files);

  const tableDescriptions = [];

  for (const file of files) {
    if (file.endsWith(".txt")) {
      const tableName = file.replace(".txt", "");
      const filePath = path.join(descriptionsDir, file);
      const content = fs.readFileSync(filePath, "utf8");

      // Separate description from schema
      const schemaStartIndex = content.indexOf("Schema:");
      let description = content;
      let schema = null;

      if (schemaStartIndex !== -1) {
        description = content.substring(0, schemaStartIndex).trim();
        schema = content.substring(schemaStartIndex).trim();
      }

      tableDescriptions.push({
        tableName,
        description,
        schema,
        filePath,
      });
    }
  }

  return tableDescriptions;
}

/**
 * Process table descriptions and generate embeddings
 */
async function processTableDescriptions(genAI, mysqlConnection, mongoClient) {
  const db = mongoClient.db(DB_NAME);
  const collection = db.collection(COLLECTION_NAME);

  // Clear existing embeddings
  await collection.deleteMany({});
  console.log("🗑️ Cleared existing embeddings");

  const tableDescriptions = readTableDescriptions();
  console.log(`📚 Found ${tableDescriptions.length} table description files`);

  const embeddings = [];

  for (const table of tableDescriptions) {
    try {
      console.log(`🔍 Processing ${table.tableName}...`);

      // Extract actual database schema
      const actualSchema = await extractTableSchema(
        mysqlConnection,
        table.tableName
      );

      // Generate embedding ONLY for tableName + description (not schema)
      const embeddingText = `${table.tableName}: ${table.description}`;
      const embedding = await generateEmbedding(genAI, embeddingText);

      // Create document for MongoDB - includes schema for SQL generation but embedding is only from name+description
      const document = {
        tableName: table.tableName,
        description: table.description,
        schema: table.schema, // Store the text schema for reference
        actualSchema: actualSchema, // Store the extracted actual schema with sample data
        embedding: embedding, // Generated only from tableName + description
        metadata: {
          filePath: table.filePath,
          embeddingDimension: EMBEDDING_DIMENSION,
          model: MODEL_NAME,
          createdAt: new Date(),
          descriptionSize: table.description.length,
          hasSchema: !!table.schema,
          hasActualSchema: !!actualSchema,
          embeddingSource: "tableName + description only",
        },
      };

      embeddings.push(document);
      console.log(
        `✅ Generated embedding for ${table.tableName} (${embedding.length} dimensions) - TableName + Description only`
      );
    } catch (error) {
      console.error(`❌ Failed to process ${table.tableName}:`, error.message);
    }
  }

  // Insert all embeddings into MongoDB
  if (embeddings.length > 0) {
    try {
      const result = await collection.insertMany(embeddings);
      console.log(
        `💾 Successfully stored ${result.insertedCount} embeddings in MongoDB`
      );
    } catch (error) {
      console.error("❌ Failed to store embeddings in MongoDB:", error.message);
      throw error;
    }
  }

  return embeddings;
}

/**
 * Create vector search index on the embedding field
 */
async function createVectorIndex(client) {
  try {
    const db = client.db(DB_NAME);
    const collection = db.collection(COLLECTION_NAME);

    // Create a vector search index for similarity search
    await collection.createIndex(
      { embedding: "vector" },
      {
        name: "vector_index",
        vectorSize: EMBEDDING_DIMENSION,
        vectorSearchOptions: {
          numCandidates: 100,
          limit: 10,
        },
      }
    );

    console.log("🔍 Created vector search index");
  } catch (error) {
    console.error("❌ Failed to create vector index:", error.message);
    // Continue without index - basic similarity search will still work
  }
}

/**
 * Test vector similarity search
 */
async function testVectorSearch(client) {
  try {
    const db = client.db(DB_NAME);
    const collection = db.collection(COLLECTION_NAME);

    // Get a sample embedding to test with
    const sampleDoc = await collection.findOne({});
    if (!sampleDoc) {
      console.log("⚠️ No embeddings found to test with");
      return;
    }

    console.log("🧪 Testing vector similarity search...");

    // Simple cosine similarity search
    const testQuery = "student information";
    const testGenAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const testEmbedding = await generateEmbedding(testGenAI, testQuery);

    // Find similar tables using cosine similarity
    const allTables = await collection.find({}).toArray();
    const similarities = allTables.map((table) => {
      const similarity = cosineSimilarity(testEmbedding, table.embedding);
      return {
        tableName: table.tableName,
        similarity: similarity,
      };
    });

    // Sort by similarity
    similarities.sort((a, b) => b.similarity - a.similarity);

    console.log('🔍 Top 3 most similar tables for "student information":');
    similarities.slice(0, 3).forEach((item, index) => {
      console.log(
        `${index + 1}. ${item.tableName} (similarity: ${item.similarity.toFixed(
          4
        )})`
      );
    });
  } catch (error) {
    console.error("❌ Vector search test failed:", error.message);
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
  let mysqlConnection;

  try {
    console.log("🚀 Starting table description embedding generation...");

    // Connect to both databases
    mongoClient = await connectToMongoDB();
    mysqlConnection = await connectToMySQL();

    // Initialize Gemini AI client
    const genAI = await initializeEmbeddingPipeline();

    // Process table descriptions with schema
    await processTableDescriptions(genAI, mysqlConnection, mongoClient);

    // Create vector index
    await createVectorIndex(mongoClient);

    // Test vector search
    await testVectorSearch(mongoClient);

    console.log("✅ Embedding generation completed successfully!");
  } catch (error) {
    console.error("❌ Script failed:", error.message);
    process.exit(1);
  } finally {
    if (mongoClient) {
      await mongoClient.close();
      console.log("🔌 MongoDB connection closed");
    }
    if (mysqlConnection) {
      await mysqlConnection.end();
      console.log("🔌 MySQL connection closed");
    }
  }
}

// Run the script - simplified condition
console.log("🔍 Checking script execution condition...");
console.log("📄 import.meta.url:", import.meta.url);
console.log("📄 process.argv[1]:", process.argv[1]);

// Always run the main function when script is executed directly
main().catch((error) => {
  console.error("❌ Unhandled error in main:", error);
  process.exit(1);
});

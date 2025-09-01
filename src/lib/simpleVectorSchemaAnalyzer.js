/**
 * Simple Vector-based Schema Analyzer Module
 *
 * This module uses text embeddings stored in MongoDB to find relevant tables
 * for a given query using basic vector similarity search.
 */
import { MongoClient } from "mongodb";
import { pipeline, env } from '@xenova/transformers';

// MongoDB connection
const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = 'dcr-assistant';
const COLLECTION_NAME = 'table_embeddings';

// Embedding model configuration
const MODEL_NAME = 'Xenova/all-MiniLM-L6-v2';
const EMBEDDING_DIMENSION = 384;

// Cache for embedding pipeline and MongoDB client
let embedderCache = null;
let mongoClientCache = null;

/**
 * Initialize MongoDB connection
 */
async function getMongoClient() {
  if (mongoClientCache) {
    return mongoClientCache;
  }

  try {
    const client = new MongoClient(MONGODB_URI);
    await client.connect();
    mongoClientCache = client;
    console.log('✅ Connected to MongoDB for vector search');
    return client;
  } catch (error) {
    console.error('❌ Failed to connect to MongoDB:', error.message);
    throw error;
  }
}

/**
 * Initialize the embedding pipeline
 */
async function getEmbedder() {
  if (embedderCache) {
    return embedderCache;
  }

  try {
    console.log('🚀 Initializing embedding pipeline for vector search...');
    
    // Set environment to avoid downloading models to user's home directory
    env.cacheDir = process.cwd() + '/.cache';
    
    const embedder = await pipeline('feature-extraction', MODEL_NAME);
    embedderCache = embedder;
    console.log('✅ Embedding pipeline initialized for vector search');
    return embedder;
  } catch (error) {
    console.error('❌ Failed to initialize embedding pipeline:', error.message);
    throw error;
  }
}

/**
 * Generate embedding for a text query
 */
async function generateQueryEmbedding(query) {
  try {
    const embedder = await getEmbedder();
    const output = await embedder(query, { pooling: 'mean', normalize: true });
    return Array.from(output.data);
  } catch (error) {
    console.error('❌ Failed to generate query embedding:', error.message);
    throw error;
  }
}

/**
 * Calculate cosine similarity between two vectors
 */
function cosineSimilarity(vecA, vecB) {
  if (vecA.length !== vecB.length) {
    throw new Error('Vectors must have the same length');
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
 * Find relevant tables using simple vector similarity search
 */
async function findRelevantTables(queryEmbedding, similarityThreshold = 0.2) {
  try {
    const client = await getMongoClient();
    const db = client.db(DB_NAME);
    const collection = db.collection(COLLECTION_NAME);
    
    // Get all table embeddings
    const allTables = await collection.find({}).toArray();
    
    if (allTables.length === 0) {
      throw new Error('No table embeddings found in database');
    }
    
    // Calculate similarities
    const similarities = allTables.map(table => {
      const similarity = cosineSimilarity(queryEmbedding, table.embedding);
      
      return {
        tableName: table.tableName,
        description: table.description,
        actualSchema: table.actualSchema,
        embedding: table.embedding,
        similarity: similarity
      };
    });
    
    // Sort by similarity and get top 3
    const topTables = similarities
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, 3);
    
    console.log(`🔍 Found top 3 most similar tables:`);
    topTables.forEach((table, index) => {
      console.log(`${index + 1}. ${table.tableName} (similarity: ${(table.similarity * 100).toFixed(1)}%)`);
    });
    
    return topTables;
    
  } catch (error) {
    console.error('❌ Error finding relevant tables:', error.message);
    throw error;
  }
}

/**
 * Extract schema information from table descriptions and actual schema
 */
function extractSchemaInfo(relevantTables) {
  const schemaAnalysis = {
    relevantTables: [],
    relationships: [],
    suggestedJoins: [],
    explanation: `Found ${relevantTables.length} relevant tables using vector similarity search.`
  };
  
  relevantTables.forEach((table) => {
    const tableInfo = {
      name: table.tableName,
      description: table.description.split('\n')[1] || table.description.substring(0, 200),
      columns: extractColumnsFromSchema(table.actualSchema, table.description),
      similarity: table.similarity,
      hasActualSchema: !!table.actualSchema
    };
    
    schemaAnalysis.relevantTables.push(tableInfo);
    
    // Extract relationships from actual schema if available
    if (table.actualSchema && table.actualSchema.constraints) {
      table.actualSchema.constraints.forEach(constraint => {
        schemaAnalysis.relationships.push({
          sourceTable: table.tableName,
          sourceColumn: constraint.COLUMN_NAME,
          targetTable: constraint.REFERENCED_TABLE_NAME,
          targetColumn: constraint.REFERENCED_COLUMN_NAME,
          description: `${table.tableName}.${constraint.COLUMN_NAME} references ${constraint.REFERENCED_TABLE_NAME}.${constraint.REFERENCED_COLUMN_NAME}`
        });
      });
    } else {
      // Fallback to text-based relationship extraction
      const relationshipMatches = table.description.match(/tbl_\w+/g);
      if (relationshipMatches) {
        relationshipMatches.forEach(relTable => {
          if (relTable !== table.tableName) {
            schemaAnalysis.relationships.push({
              sourceTable: table.tableName,
              sourceColumn: 'id',
              targetTable: relTable,
              targetColumn: 'id',
              description: `${table.tableName} has a relationship with ${relTable}`
            });
          }
        });
      }
    }
  });
  
  return schemaAnalysis;
}

/**
 * Extract column information from actual schema or description
 */
function extractColumnsFromSchema(actualSchema, description) {
  if (actualSchema && actualSchema.columns) {
    return actualSchema.columns.map(col => ({
      name: col.name,
      type: col.type,
      description: `${col.name} (${col.type})${col.key === 'PRI' ? ' - Primary Key' : ''}${col.null === 'NO' ? ' - Not Null' : ''}`
    }));
  }
  
  // Fallback to description parsing
  const columns = [];
  const lines = description.split('\n');
  
  for (const line of lines) {
    if (line.includes(':') && !line.startsWith('Meta') && !line.startsWith('Table') && !line.startsWith('Column') && !line.startsWith('Relationships')) {
      const colonIndex = line.indexOf(':');
      if (colonIndex > 0) {
        const columnName = line.substring(0, colonIndex).trim();
        const description = line.substring(colonIndex + 1).trim();
        
        if (columnName && description && columnName.length < 50) {
          columns.push({
            name: columnName,
            type: 'VARCHAR(255)',
            description: description
          });
        }
      }
    }
  }
  
  return columns;
}

/**
 * Simple schema analysis with vector similarity
 */
export async function analyzeSchemaForQuery(userQuery) {
  try {
    console.log(`🔍 Analyzing schema for query using simple vector similarity: "${userQuery}"`);
    
    // Generate embedding for the user query
    const queryEmbedding = await generateQueryEmbedding(userQuery);
    console.log(`📊 Generated query embedding (${queryEmbedding.length} dimensions)`);
    
    // Find relevant tables using simple vector similarity
    const relevantTables = await findRelevantTables(queryEmbedding);
    
    if (relevantTables.length === 0) {
      throw new Error('No relevant tables found for the query');
    }
    
    // Extract schema information
    const schemaAnalysis = extractSchemaInfo(relevantTables);
    
    console.log(`✅ Successfully analyzed schema using simple vector similarity. Found ${schemaAnalysis.relevantTables.length} relevant tables.`);
    
    return {
      success: true,
      schemaAnalysis,
      vectorSearchResults: relevantTables
    };
    
  } catch (error) {
    console.error(`❌ Error analyzing schema with simple vector similarity: ${error.message}`);
    return {
      success: false,
      reason: `Simple vector-based schema analysis failed: ${error.message}`,
    };
  }
}

/**
 * Simple schema context formatting
 */
export function formatSchemaContext(schemaAnalysis) {
  let context = "# Database Schema (Vector Search):\n\n";
  
  // Format tables
  if (schemaAnalysis.relevantTables && schemaAnalysis.relevantTables.length > 0) {
    context += "## Tables\n\n";
    schemaAnalysis.relevantTables.forEach((table) => {
      context += `### ${table.name}\n`;
      context += `${table.description}\n\n`;
      
      if (table.similarity !== undefined) {
        context += `**Similarity Score:** ${(table.similarity * 100).toFixed(1)}%\n\n`;
      }
      
      if (table.hasActualSchema) {
        context += `**Has Actual Schema:** ✅\n\n`;
      }
      
      if (table.columns && table.columns.length > 0) {
        context += "Columns:\n";
        table.columns.forEach((column) => {
          context += `- ${column.name}: ${column.type} - ${column.description}\n`;
        });
        context += "\n";
      }
    });
  }
  
  // Format relationships
  if (schemaAnalysis.relationships && schemaAnalysis.relationships.length > 0) {
    context += "## Relationships\n\n";
    schemaAnalysis.relationships.forEach((rel) => {
      context += `- ${rel.description}\n`;
    });
    context += "\n";
  }
  
  // Add explanation
  if (schemaAnalysis.explanation) {
    context += `## Analysis\n\n${schemaAnalysis.explanation}\n`;
  }
  
  return context;
}

/**
 * Get embeddings statistics
 */
export async function getEmbeddingsStats() {
  try {
    const client = await getMongoClient();
    const db = client.db(DB_NAME);
    const collection = db.collection(COLLECTION_NAME);
    
    const count = await collection.countDocuments();
    const sample = await collection.findOne({});
    
    return {
      totalTables: count,
      embeddingDimension: sample ? sample.metadata?.embeddingDimension : EMBEDDING_DIMENSION,
      model: sample ? sample.metadata?.model : MODEL_NAME,
      lastUpdated: sample ? sample.metadata?.createdAt : null,
      hasSchema: sample ? sample.metadata?.hasSchema : false
    };
  } catch (error) {
    console.error('❌ Error getting embeddings stats:', error.message);
    return null;
  }
}

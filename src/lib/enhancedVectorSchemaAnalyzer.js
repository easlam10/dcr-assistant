/**
 * Enhanced Vector-based Schema Analyzer Module
 *
 * This module uses text embeddings stored in MongoDB to find relevant tables
 * for a given query using vector similarity search, with enhanced fuzzy matching
 * and entity recognition capabilities.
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
 * Enhanced entity extraction with fuzzy matching
 */
function extractEntitiesWithFuzzyMatching(query) {
  const entities = [];
  const lowerQuery = query.toLowerCase();
  
  // Campus name patterns with fuzzy matching
  const campusPatterns = [
    {
      pattern: /jail\s*road\s*(boys?|girls?)?/i,
      normalized: 'jail road',
      aliases: ['jail road', 'jailroad', 'jail road campus', 'jail road boys', 'jail road girls']
    },
    {
      pattern: /(boys?|girls?)\s*campus/i,
      normalized: 'campus',
      aliases: ['boys campus', 'girls campus', 'boys', 'girls']
    },
    {
      pattern: /main\s*campus/i,
      normalized: 'main campus',
      aliases: ['main campus', 'main', 'central campus']
    },
    {
      pattern: /branch\s*campus/i,
      normalized: 'branch campus',
      aliases: ['branch campus', 'branch', 'satellite campus']
    }
  ];
  
  // Extract campus entities with fuzzy matching
  campusPatterns.forEach(campus => {
    const match = query.match(campus.pattern);
    if (match) {
      entities.push({
        type: 'campus',
        value: match[0],
        normalized: campus.normalized,
        aliases: campus.aliases,
        confidence: 1.0
      });
    } else {
      // Fuzzy matching for campus names
      const fuzzyMatch = findFuzzyMatch(lowerQuery, campus.aliases);
      if (fuzzyMatch) {
        entities.push({
          type: 'campus',
          value: fuzzyMatch.matched,
          normalized: campus.normalized,
          aliases: campus.aliases,
          confidence: fuzzyMatch.confidence
        });
      }
    }
  });
  
  // Extract role entities
  const rolePatterns = [
    { pattern: /faculty|staff|employee/i, value: 'faculty', aliases: ['faculty', 'staff', 'employee', 'teacher', 'instructor'] },
    { pattern: /student|applicant/i, value: 'student', aliases: ['student', 'applicant', 'learner', 'pupil'] },
    { pattern: /attendance/i, value: 'attendance', aliases: ['attendance', 'presence', 'absence'] }
  ];
  
  rolePatterns.forEach(role => {
    if (role.pattern.test(query)) {
      entities.push({
        type: 'role',
        value: role.value,
        aliases: role.aliases,
        confidence: 1.0
      });
    }
  });
  
  return entities;
}

/**
 * Find fuzzy matches using Levenshtein distance
 */
function findFuzzyMatch(text, candidates, threshold = 0.7) {
  let bestMatch = null;
  let bestScore = 0;
  
  candidates.forEach(candidate => {
    const score = calculateSimilarity(text, candidate.toLowerCase());
    if (score > bestScore && score >= threshold) {
      bestScore = score;
      bestMatch = {
        matched: candidate,
        confidence: score
      };
    }
  });
  
  return bestMatch;
}

/**
 * Calculate similarity between two strings
 */
function calculateSimilarity(str1, str2) {
  const longer = str1.length > str2.length ? str1 : str2;
  const shorter = str1.length > str2.length ? str2 : str1;
  
  if (longer.length === 0) return 1.0;
  
  const distance = levenshteinDistance(longer, shorter);
  return (longer.length - distance) / longer.length;
}

/**
 * Calculate Levenshtein distance
 */
function levenshteinDistance(str1, str2) {
  const matrix = [];
  
  for (let i = 0; i <= str2.length; i++) {
    matrix[i] = [i];
  }
  
  for (let j = 0; j <= str1.length; j++) {
    matrix[0][j] = j;
  }
  
  for (let i = 1; i <= str2.length; i++) {
    for (let j = 1; j <= str1.length; j++) {
      if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  
  return matrix[str2.length][str1.length];
}

/**
 * Enhanced table relevance scoring
 */
function calculateEnhancedTableRelevance(table, query, entities) {
  let score = 0;
  
  // Base vector similarity score
  if (table.similarity) {
    score += table.similarity * 0.6;
  }
  
  // Entity matching score
  if (entities.length > 0) {
    const entityMatches = entities.filter(entity => {
      const tableContent = (table.description + ' ' + JSON.stringify(table.actualSchema || {})).toLowerCase();
      return entity.aliases.some(alias => tableContent.includes(alias.toLowerCase()));
    });
    
    score += (entityMatches.length / entities.length) * 0.3;
  }
  
  // Schema relevance score
  if (table.actualSchema) {
    const schemaRelevance = calculateSchemaRelevance(table.actualSchema, query);
    score += schemaRelevance * 0.1;
  }
  
  return Math.min(score, 1.0);
}

/**
 * Calculate schema relevance based on actual database structure
 */
function calculateSchemaRelevance(schema, query) {
  let relevance = 0;
  const lowerQuery = query.toLowerCase();
  
  // Check column names
  if (schema.columns) {
    const columnMatches = schema.columns.filter(col => 
      lowerQuery.includes(col.name.toLowerCase())
    );
    relevance += (columnMatches.length / schema.columns.length) * 0.5;
  }
  
  // Check sample data for relevance
  if (schema.sampleData && schema.sampleData.length > 0) {
    const sampleDataStr = JSON.stringify(schema.sampleData).toLowerCase();
    const queryWords = lowerQuery.split(/\s+/).filter(word => word.length > 3);
    const wordMatches = queryWords.filter(word => sampleDataStr.includes(word));
    relevance += (wordMatches.length / queryWords.length) * 0.3;
  }
  
  // Check constraints for relationship relevance
  if (schema.constraints && schema.constraints.length > 0) {
    const constraintRelevance = schema.constraints.length * 0.1;
    relevance += Math.min(constraintRelevance, 0.2);
  }
  
  return relevance;
}

/**
 * Find relevant tables using enhanced vector similarity search
 */
async function findRelevantTables(queryEmbedding, query, entities, similarityThreshold = 0.25) {
  try {
    const client = await getMongoClient();
    const db = client.db(DB_NAME);
    const collection = db.collection(COLLECTION_NAME);
    
    // Get all table embeddings
    const allTables = await collection.find({}).toArray();
    
    if (allTables.length === 0) {
      throw new Error('No table embeddings found in database');
    }
    
    // Calculate enhanced similarities
    const similarities = allTables.map(table => {
      const baseSimilarity = cosineSimilarity(queryEmbedding, table.embedding);
      const enhancedRelevance = calculateEnhancedTableRelevance(table, query, entities);
      
      return {
        tableName: table.tableName,
        description: table.description,
        actualSchema: table.actualSchema,
        embedding: table.embedding,
        baseSimilarity: baseSimilarity,
        enhancedRelevance: enhancedRelevance,
        finalScore: (baseSimilarity * 0.7) + (enhancedRelevance * 0.3)
      };
    });
    
    // Filter by enhanced threshold and sort by final score
    const relevantTables = similarities
      .filter(item => item.finalScore >= similarityThreshold)
      .sort((a, b) => b.finalScore - a.baseSimilarity);
    
    console.log(`🔍 Found ${relevantTables.length} relevant tables with enhanced scoring >= ${similarityThreshold}`);
    
    // If no tables meet the threshold, return the top 3 most similar
    if (relevantTables.length === 0) {
      const topTables = similarities
        .sort((a, b) => b.finalScore - a.finalScore)
        .slice(0, 3);
      
      console.log(`⚠️ No tables met enhanced threshold, returning top ${topTables.length} most similar`);
      return topTables;
    }
    
    // Limit to top 5 most relevant tables
    return relevantTables.slice(0, 5);
    
  } catch (error) {
    console.error('❌ Error finding relevant tables:', error.message);
    throw error;
  }
}

/**
 * Extract schema information from table descriptions and actual schema
 */
function extractEnhancedSchemaInfo(relevantTables) {
  const schemaAnalysis = {
    relevantTables: [],
    relationships: [],
    suggestedJoins: [],
    explanation: `Found ${relevantTables.length} relevant tables using enhanced vector similarity search with fuzzy matching.`
  };
  
  relevantTables.forEach((table, index) => {
    const tableInfo = {
      name: table.tableName,
      description: table.description.split('\n')[1] || table.description.substring(0, 200),
      columns: extractColumnsFromSchema(table.actualSchema, table.description),
      similarity: table.finalScore,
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
 * Enhanced schema analysis with fuzzy matching and entity recognition
 */
export async function analyzeSchemaForQuery(userQuery) {
  try {
    console.log(`🔍 Analyzing schema for query using enhanced vector similarity: "${userQuery}"`);
    
    // Extract entities with fuzzy matching
    const entities = extractEntitiesWithFuzzyMatching(userQuery);
    console.log(`🔍 Extracted entities:`, entities);
    
    // Generate embedding for the user query
    const queryEmbedding = await generateQueryEmbedding(userQuery);
    console.log(`📊 Generated query embedding (${queryEmbedding.length} dimensions)`);
    
    // Find relevant tables using enhanced vector similarity
    const relevantTables = await findRelevantTables(queryEmbedding, userQuery, entities);
    
    if (relevantTables.length === 0) {
      throw new Error('No relevant tables found for the query');
    }
    
    // Extract enhanced schema information
    const schemaAnalysis = extractEnhancedSchemaInfo(relevantTables);
    
    console.log(`✅ Successfully analyzed schema using enhanced vector similarity. Found ${schemaAnalysis.relevantTables.length} relevant tables.`);
    
    return {
      success: true,
      schemaAnalysis,
      vectorSearchResults: relevantTables,
      extractedEntities: entities
    };
    
  } catch (error) {
    console.error(`❌ Error analyzing schema with enhanced vector similarity: ${error.message}`);
    return {
      success: false,
      reason: `Enhanced vector-based schema analysis failed: ${error.message}`,
    };
  }
}

/**
 * Enhanced schema context formatting
 */
export function formatEnhancedSchemaContext(schemaAnalysis, entities = []) {
  let context = "# Enhanced Database Schema (Vector Search + Fuzzy Matching):\n\n";
  
  // Add entity information
  if (entities.length > 0) {
    context += "## Extracted Entities\n\n";
    entities.forEach(entity => {
      context += `- **${entity.type}**: ${entity.value} (confidence: ${(entity.confidence * 100).toFixed(1)}%)\n`;
      if (entity.aliases && entity.aliases.length > 0) {
        context += `  - Aliases: ${entity.aliases.join(', ')}\n`;
      }
    });
    context += "\n";
  }
  
  // Format tables
  if (schemaAnalysis.relevantTables && schemaAnalysis.relevantTables.length > 0) {
    context += "## Tables\n\n";
    schemaAnalysis.relevantTables.forEach((table) => {
      context += `### ${table.name}\n`;
      context += `${table.description}\n\n`;
      
      if (table.similarity !== undefined) {
        context += `**Enhanced Score:** ${(table.similarity * 100).toFixed(1)}%\n\n`;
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
 * Get enhanced embeddings statistics
 */
export async function getEnhancedEmbeddingsStats() {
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
    console.error('❌ Error getting enhanced embeddings stats:', error.message);
    return null;
  }
}

/**
 * Script to parse dcrTables.txt and store table metadata in MongoDB
 * This creates a fallback collection for table selection when vector similarity is low
 */

import { MongoClient } from "mongodb";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = "dcr-assistant";
const TABLE_METADATA_COLLECTION = "table_metadata";

/**
 * Parse the dcrTables.txt file and extract table information
 */
function parseTableMetadata(filePath) {
  try {
    console.log("📖 Reading dcrTables.txt file...");
    const content = fs.readFileSync(filePath, "utf8");

    const tables = [];
    const sections = content
      .split(/\n\s*\n/)
      .filter((section) => section.trim());

    for (const section of sections) {
      const lines = section.trim().split("\n");
      if (lines.length < 2) continue;

      const table = {
        name: "",
        description: "",
        relationships: [],
        questions: null,
        tableNumber: null,
      };

      for (const line of lines) {
        const trimmedLine = line.trim();

        if (trimmedLine.match(/^\d+\.\s*tbl_/)) {
          // Extract table number and name
          const match = trimmedLine.match(/^(\d+)\.\s*(tbl_\w+)/);
          if (match) {
            table.tableNumber = parseInt(match[1]);
            table.name = match[2];
          }
        } else if (trimmedLine.startsWith("name:")) {
          table.name = trimmedLine.replace("name:", "").trim();
        } else if (trimmedLine.startsWith("description:")) {
          table.description = trimmedLine.replace("description:", "").trim();
        } else if (trimmedLine.startsWith("relationships:")) {
          // Parse relationships - continue reading until we hit 'questions:'
          const relationshipLines = [];
          let i = lines.indexOf(line) + 1;
          while (
            i < lines.length &&
            !lines[i].trim().startsWith("questions:")
          ) {
            const relLine = lines[i].trim();
            if (
              relLine &&
              !relLine.startsWith("tbl_") &&
              !relLine.includes("via")
            ) {
              // This is a relationship description
              relationshipLines.push(relLine);
            } else if (relLine.includes("tbl_") && relLine.includes("via")) {
              // This is a specific relationship
              relationshipLines.push(relLine);
            }
            i++;
          }
          table.relationships = relationshipLines.filter(
            (rel) => rel.length > 0
          );
        } else if (trimmedLine.startsWith("questions:")) {
          const questionsText = trimmedLine.replace("questions:", "").trim();
          table.questions = questionsText === "null" ? null : questionsText;
        }
      }

      if (table.name && table.name.startsWith("tbl_")) {
        tables.push(table);
      }
    }

    console.log(`✅ Parsed ${tables.length} tables from dcrTables.txt`);
    return tables;
  } catch (error) {
    console.error("❌ Error parsing dcrTables.txt:", error.message);
    throw error;
  }
}

/**
 * Store table metadata in MongoDB
 */
async function storeTableMetadata(tables) {
  const client = new MongoClient(MONGODB_URI);

  try {
    console.log("🔌 Connecting to MongoDB...");
    await client.connect();
    console.log("✅ Connected to MongoDB");

    const db = client.db(DB_NAME);
    const collection = db.collection(TABLE_METADATA_COLLECTION);

    // Clear existing data
    console.log("🗑️ Clearing existing table metadata...");
    await collection.deleteMany({});

    // Insert new data
    console.log("📝 Storing table metadata...");
    const result = await collection.insertMany(tables);
    console.log(`✅ Stored ${result.insertedCount} table metadata records`);

    // Create index on table name for faster lookups
    console.log("🔍 Creating index on table name...");
    await collection.createIndex({ name: 1 });
    await collection.createIndex({ tableNumber: 1 });

    console.log("✅ Table metadata storage completed successfully");

    return result;
  } catch (error) {
    console.error("❌ Error storing table metadata:", error.message);
    throw error;
  } finally {
    await client.close();
    console.log("🔌 MongoDB connection closed");
  }
}

/**
 * Main function
 */
async function main() {
  try {
    console.log("🚀 Starting table metadata parsing and storage...");

    // Get the path to dcrTables.txt
    const dcrTablesPath = path.join(process.cwd(), "..", "dcrTables.txt");

    if (!fs.existsSync(dcrTablesPath)) {
      throw new Error(`dcrTables.txt file not found at: ${dcrTablesPath}`);
    }

    // Parse the file
    const tables = parseTableMetadata(dcrTablesPath);

    // Store in MongoDB
    await storeTableMetadata(tables);

    console.log(
      "🎉 Table metadata parsing and storage completed successfully!"
    );

    // Display summary
    console.log("\n📊 Summary:");
    console.log(`   Total tables parsed: ${tables.length}`);
    console.log(
      `   Tables with relationships: ${
        tables.filter((t) => t.relationships.length > 0).length
      }`
    );
    console.log(
      `   Tables with questions: ${tables.filter((t) => t.questions).length}`
    );
  } catch (error) {
    console.error("❌ Script failed:", error.message);
    process.exit(1);
  }
}

// Run the script
main();

import { NextResponse } from "next/server";
import { analyzeSchemaForQuery } from "@/lib/schemaAnalyzer";
import { generateSQLQuery, executeSQLQuerySafely } from "@/lib/queryBuilder";
import { generateNaturalLanguageResponse } from "@/lib/responseGenerator";
import { query } from "@/lib/db";

export async function POST(request) {
  try {
    const { message, mode = "execute" } = await request.json();

    if (!message || typeof message !== "string") {
      return NextResponse.json(
        { error: "Message is required and must be a string" },
        { status: 400 }
      );
    }

    // Check database connection
    try {
      await query("SELECT 1");
    } catch (dbError) {
      return NextResponse.json(
        {
          error: "Database connection required for SQL analysis",
          details: dbError.message,
        },
        { status: 503 }
      );
    }

    // Step 1: Analyze schema with Gemini
    console.log("🔍 Step 1: Analyzing schema...");
    const schemaAnalysis = await analyzeSchemaForQuery(message);
    
    if (!schemaAnalysis.success) {
      return NextResponse.json(
        { error: `Schema analysis failed: ${schemaAnalysis.reason}` },
        { status: 500 }
      );
    }
    
    // Step 2: Generate SQL query with GPT
    console.log("🔍 Step 2: Generating SQL query...");
    const sqlGenerationResult = await generateSQLQuery(
      message,
      schemaAnalysis.schemaAnalysis,
      null
    );
    
    if (!sqlGenerationResult.success) {
      return NextResponse.json(
        { error: `SQL generation failed: ${sqlGenerationResult.reason}` },
        { status: 500 }
      );
    }
    
    // Step 3: Execute SQL query if mode is execute
    let executionResult = null;
    if (mode === "execute") {
      console.log("🔍 Step 3: Executing SQL query...");
      executionResult = await executeSQLQuerySafely(sqlGenerationResult.query);
      
      if (!executionResult.success) {
        return NextResponse.json(
          { error: `Query execution failed: ${executionResult.reason}` },
          { status: 500 }
        );
      }
    }
    
    // Step 4: Generate natural language response with Gemini if we have results
    let naturalLanguageResponse = null;
    if (executionResult) {
      console.log("🔍 Step 4: Generating natural language response...");
      naturalLanguageResponse = await generateNaturalLanguageResponse(
        message,
        executionResult.query,
        executionResult,
        null
      );
    }

    return NextResponse.json({
      response: naturalLanguageResponse || "Query generated but not executed",
      sql: sqlGenerationResult.query,
      timestamp: new Date().toISOString(),
      mode: mode,
      results: executionResult ? executionResult.results : null,
      rowCount: executionResult ? executionResult.rowCount : 0,
      relevantTables: schemaAnalysis.schemaAnalysis.relevantTables.map(t => t.name),
      relevantRelationships: schemaAnalysis.schemaAnalysis.relationships.length
    });
  } catch (error) {
    console.error("SQL Analysis API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function GET(request) {
  try {
    // Return information about the SQL schema file
    const fs = require('fs');
    const path = require('path');
    
    const sqlFilePath = path.join(process.cwd(), "Selected for DCR.sql");
    
    try {
      const stats = fs.statSync(sqlFilePath);
      
      return NextResponse.json({
        file: "Selected for DCR.sql",
        size: stats.size,
        lastModified: stats.mtime,
        status: "available",
        message: "Use POST to analyze SQL queries"
      });
    } catch (fsError) {
      return NextResponse.json({
        error: "SQL schema file not found",
        details: fsError.message,
        status: "unavailable"
      }, { status: 404 });
    }
  } catch (error) {
    console.error("SQL Analysis GET error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

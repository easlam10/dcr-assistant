import { NextResponse } from "next/server";
import {
  generateResponse,
  checkDatabaseConnection,
  readSQLFile,
  parseSQLFile,
} from "@/lib/gemini";

export async function POST(request) {
  try {
    const { message, sqlFilePath, mode = "direct" } = await request.json();

    if (!message || typeof message !== "string") {
      return NextResponse.json(
        { error: "Message is required and must be a string" },
        { status: 400 }
      );
    }

    if (!sqlFilePath) {
      return NextResponse.json(
        { error: "SQL file path is required" },
        { status: 400 }
      );
    }

    // Read and validate SQL file
    const sqlContent = readSQLFile(sqlFilePath);
    if (!sqlContent) {
      return NextResponse.json(
        { error: "Could not read the SQL file. Please check the file path." },
        { status: 404 }
      );
    }

    // Parse SQL file to get structure info
    const { tableStructure, sampleData } = parseSQLFile(sqlContent);

    // If SQL execution mode is requested, check database connection
    if (mode === "execute") {
      const dbStatus = await checkDatabaseConnection();
      if (!dbStatus.connected) {
        return NextResponse.json(
          {
            error: "Database connection required for SQL execution mode",
            details: dbStatus.message,
            suggestion:
              "Use mode 'direct' for file analysis without database connection",
          },
          { status: 503 }
        );
      }
    }

    // Generate AI response
    const aiResponse = await generateResponse(message, [], sqlFilePath, mode);

    return NextResponse.json({
      response: aiResponse,
      timestamp: new Date().toISOString(),
      mode: mode,
      sqlFile: sqlFilePath,
      tableStructure: tableStructure ? "Available" : "Not found",
      sampleData: sampleData ? "Available" : "Not found",
      fileSize: sqlContent.length,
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
    // Return information about available SQL files
    const { searchParams } = new URL(request.url);
    const sqlFilePath = searchParams.get("file");

    if (sqlFilePath) {
      const sqlContent = readSQLFile(sqlFilePath);
      if (!sqlContent) {
        return NextResponse.json(
          { error: "SQL file not found" },
          { status: 404 }
        );
      }

      const { tableStructure, sampleData } = parseSQLFile(sqlContent);

      return NextResponse.json({
        file: sqlFilePath,
        size: sqlContent.length,
        hasTableStructure: !!tableStructure,
        hasSampleData: !!sampleData,
        preview:
          sqlContent.substring(0, 500) + (sqlContent.length > 500 ? "..." : ""),
      });
    }

    // Return list of available SQL files
    return NextResponse.json({
      availableFiles: [
        "Sample-SQL-File-100-Rows.sql",
        "DCR with Data.sql",
        "Selected for DCR.sql",
      ],
      message: "Use ?file=filename to get specific file info",
    });
  } catch (error) {
    console.error("SQL Analysis GET error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { query, checkDatabaseConnection } from "@/lib/db.js";

export async function GET() {
  try {
    // Check database connection
    const dbStatus = await checkDatabaseConnection();

    if (!dbStatus.connected) {
      return NextResponse.json(
        {
          error: "Database connection failed",
          details: dbStatus.message,
        },
        { status: 503 }
      );
    }

    // Get some basic database information
    const tables = await query("SHOW TABLES");
    const tableNames = tables.map((row) => Object.values(row)[0]);

    // Get row counts for some key tables
    const tableStats = {};
    for (const table of tableNames.slice(0, 10)) {
      // Limit to first 10 tables
      try {
        const [countResult] = await query(
          `SELECT COUNT(*) as count FROM ${table}`
        );
        tableStats[table] = countResult.count;
      } catch (error) {
        tableStats[table] = "Error: " + error.message;
      }
    }

    return NextResponse.json({
      status: "Connected",
      message: dbStatus.message,
      database: "kips_erp",
      totalTables: tableNames.length,
      tableNames: tableNames,
      tableStats: tableStats,
    });
  } catch (error) {
    console.error("Test DB API error:", error);
    return NextResponse.json(
      { error: "Internal server error", details: error.message },
      { status: 500 }
    );
  }
}


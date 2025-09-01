import mysql from "mysql2/promise";

const dbConfig = {
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "kips_erp",
  port: process.env.DB_PORT || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
};

console.log("🗄️ Database Configuration:");
console.log(`   Host: ${dbConfig.host}`);
console.log(`   User: ${dbConfig.user}`);
console.log(`   Database: ${dbConfig.database}`);
console.log(`   Port: ${dbConfig.port}`);
console.log(`   Connection Limit: ${dbConfig.connectionLimit}`);

let pool;

export async function getConnection() {
  if (!pool) {
    console.log("🔌 Creating new database connection pool...");
    pool = mysql.createPool(dbConfig);
    console.log("✅ Database connection pool created successfully");
  } else {
    console.log("🔄 Reusing existing database connection pool");
  }
  return pool;
}

export async function query(sql, params = []) {
  console.log("🔍 Executing database query...");
  console.log(`   SQL: ${sql}`);
  console.log(`   Params: ${JSON.stringify(params)}`);
  
  const connection = await getConnection();
  try {
    console.log("📤 Sending query to database...");
    const [rows] = await connection.execute(sql, params);
    console.log(`✅ Query executed successfully. Rows returned: ${rows.length}`);
    return rows;
  } catch (error) {
    console.error("❌ Database query error:", error);
    console.error(`   Failed SQL: ${sql}`);
    console.error(`   Failed Params: ${JSON.stringify(params)}`);
    throw error;
  }
}

export async function getTableData(tableName, limit = 100) {
  try {
    console.log(`📊 Getting data from table: ${tableName} (limit: ${limit})`);
    const sql = `SELECT * FROM ${tableName} LIMIT ?`;
    return await query(sql, [limit]);
  } catch (error) {
    console.error(`❌ Error fetching data from ${tableName}:`, error);
    return [];
  }
}

export async function searchDatabase(searchTerm) {
  try {
    console.log(`🔍 Searching database for: "${searchTerm}"`);
    // Search across multiple relevant tables
    const tables = [
      "tbl_applicants",
      "tbl_programs",
      "tbl_campuses",
      "tbl_sessions",
      "tbl_fee_structure",
      "tbl_staff_basic",
    ];

    let allResults = [];

    for (const table of tables) {
      try {
        console.log(`   🔍 Searching table: ${table}`);
        // Get table structure to find text columns
        const columns = await query(`DESCRIBE ${table}`);
        const textColumns = columns
          .filter(
            (col) =>
              col.Type.includes("varchar") ||
              col.Type.includes("text") ||
              col.Type.includes("char")
          )
          .map((col) => col.Field);

        if (textColumns.length > 0) {
          const whereClause = textColumns
            .map((col) => `${col} LIKE ?`)
            .join(" OR ");

          const sql = `SELECT *, '${table}' as source_table FROM ${table} WHERE ${whereClause} LIMIT 10`;
          const params = textColumns.map(() => `%${searchTerm}%`);

          const results = await query(sql, params);
          console.log(`   ✅ Found ${results.length} results in ${table}`);
          allResults.push(...results);
        }
      } catch (error) {
        console.error(`   ❌ Error searching table ${table}:`, error);
      }
    }

    console.log(`🎯 Total search results: ${allResults.length}`);
    return allResults;
  } catch (error) {
    console.error("❌ Database search error:", error);
    return [];
  }
}

/**
 * Check database connection and return status
 * @returns {Promise<Object>} Connection status
 */
export async function checkDatabaseConnection() {
  try {
    console.log("🔌 Checking database connection...");
    const connection = await getConnection();
    await connection.execute("SELECT 1");
    console.log("✅ Database connection successful");
    return {
      connected: true,
      message: "Database connection successful",
    };
  } catch (error) {
    console.error("❌ Database connection failed:", error);
    return {
      connected: false,
      message: `Database connection failed: ${error.message}`,
      error: error,
    };
  }
}
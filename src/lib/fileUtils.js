/**
 * File utilities for the application
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Get current directory
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Read a SQL file from the filesystem
 * @param {string} sqlFilePath - Path to the SQL file
 * @returns {string} SQL file content
 */
export function readSQLFile(sqlFilePath) {
  try {
    // Handle both absolute and relative paths
    const fullPath = path.isAbsolute(sqlFilePath)
      ? sqlFilePath
      : path.join(process.cwd(), sqlFilePath);
    
    console.log(`📁 Reading SQL file: ${sqlFilePath}`);
    console.log(`📍 Full path: ${fullPath}`);
    
    const content = fs.readFileSync(fullPath, 'utf8');
    console.log(`✅ SQL file read successfully. Size: ${content.length} characters`);
    console.log(`📊 First 200 characters: ${content.substring(0, 200)}`);
    
    return content;
  } catch (error) {
    console.error(`❌ Error reading SQL file: ${error.message}`);
    return null;
  }
}
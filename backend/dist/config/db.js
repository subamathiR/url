"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.pool = void 0;
exports.initDb = initDb;
const pg_1 = require("pg");
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const databaseUrl = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/url_shortener';
// Function to initialize the database and tables
async function initDb() {
    // 1. Connect to default 'postgres' database to check/create 'url_shortener'
    // Try to parse connection string and target postgres db
    const defaultUrl = databaseUrl.replace(/\/url_shortener(\?.*)?$/, '/postgres$1');
    console.log(`Connecting to default DB to check/create 'url_shortener' database...`);
    const initPool = new pg_1.Pool({ connectionString: defaultUrl });
    try {
        const res = await initPool.query("SELECT 1 FROM pg_database WHERE datname = 'url_shortener'");
        if (res.rowCount === 0) {
            console.log("Database 'url_shortener' does not exist. Creating it...");
            await initPool.query("CREATE DATABASE url_shortener");
            console.log("Database 'url_shortener' created successfully.");
        }
        else {
            console.log("Database 'url_shortener' already exists.");
        }
    }
    catch (err) {
        console.error("Error checking/creating database:", err);
    }
    finally {
        await initPool.end();
    }
    // 2. Connect to 'url_shortener' and create tables if not exists
    const pool = new pg_1.Pool({ connectionString: databaseUrl });
    const createTablesQuery = `
    -- Users Table
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(50) UNIQUE NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    -- URLs Table
    CREATE TABLE IF NOT EXISTS urls (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      original_url TEXT NOT NULL,
      short_code VARCHAR(50) UNIQUE NOT NULL,
      custom_alias VARCHAR(50) UNIQUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      expires_at TIMESTAMP,
      clicks_count INTEGER DEFAULT 0,
      is_active BOOLEAN DEFAULT TRUE
    );

    -- Ensure is_active is added if table already exists
    ALTER TABLE urls ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;

    -- Ensure password_hash is added if table already exists
    ALTER TABLE urls ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);

    -- Clicks (Analytics) Table
    CREATE TABLE IF NOT EXISTS clicks (
      id SERIAL PRIMARY KEY,
      url_id INTEGER NOT NULL REFERENCES urls(id) ON DELETE CASCADE,
      visited_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      ip_address VARCHAR(45),
      browser VARCHAR(100),
      os VARCHAR(100),
      country VARCHAR(100)
    );

    -- Indexes for performance
    CREATE INDEX IF NOT EXISTS idx_urls_user ON urls(user_id);
    CREATE INDEX IF NOT EXISTS idx_urls_code ON urls(short_code);
    CREATE INDEX IF NOT EXISTS idx_clicks_url ON clicks(url_id);
  `;
    try {
        await pool.query(createTablesQuery);
        console.log("Database tables initialized successfully.");
    }
    catch (err) {
        console.error("Error creating tables:", err);
        throw err;
    }
}
// Export pool instance connected to url_shortener
exports.pool = new pg_1.Pool({ connectionString: databaseUrl });

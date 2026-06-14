import { initDb, pool } from './config/db';

async function test() {
  console.log("Starting DB initialization test...");
  try {
    await initDb();
    console.log("Database initialized successfully!");
    
    const res = await pool.query("SELECT * FROM information_schema.tables WHERE table_name = 'users'");
    if (res.rowCount && res.rowCount > 0) {
      console.log("Verified: 'users' table exists!");
    } else {
      console.error("Error: 'users' table not found!");
    }

    const resUrls = await pool.query("SELECT * FROM information_schema.tables WHERE table_name = 'urls'");
    if (resUrls.rowCount && resUrls.rowCount > 0) {
      console.log("Verified: 'urls' table exists!");
    } else {
      console.error("Error: 'urls' table not found!");
    }
  } catch (err) {
    console.error("Test failed with error:", err);
  } finally {
    await pool.end();
    console.log("DB pool closed. Test finished.");
  }
}

test();

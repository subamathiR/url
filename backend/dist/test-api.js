"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = require("./config/db");
async function test() {
    console.log("Starting DB initialization test...");
    try {
        await (0, db_1.initDb)();
        console.log("Database initialized successfully!");
        const res = await db_1.pool.query("SELECT * FROM information_schema.tables WHERE table_name = 'users'");
        if (res.rowCount && res.rowCount > 0) {
            console.log("Verified: 'users' table exists!");
        }
        else {
            console.error("Error: 'users' table not found!");
        }
        const resUrls = await db_1.pool.query("SELECT * FROM information_schema.tables WHERE table_name = 'urls'");
        if (resUrls.rowCount && resUrls.rowCount > 0) {
            console.log("Verified: 'urls' table exists!");
        }
        else {
            console.error("Error: 'urls' table not found!");
        }
    }
    catch (err) {
        console.error("Test failed with error:", err);
    }
    finally {
        await db_1.pool.end();
        console.log("DB pool closed. Test finished.");
    }
}
test();

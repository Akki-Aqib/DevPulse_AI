import "../env.js";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { logger } from "../lib/logger.js";

async function runMigrations() {
  const pool = new Pool({ connectionString: process.env["DATABASE_URL"] });
  const db = drizzle(pool);

  logger.info("Running database migrations...");
  await migrate(db, { migrationsFolder: "./src/db/migrations" });
  logger.info("Migrations complete");

  await pool.end();
}

runMigrations().catch((err) => {
  logger.error("Migration failed:", err);
  process.exit(1);
});
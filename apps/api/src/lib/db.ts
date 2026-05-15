import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { logger } from "./logger.js";

const pool = new Pool({
  connectionString: process.env["DATABASE_URL"],
  max: 20,              // max pool size
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on("error", (err) => {
  logger.error("Unexpected PostgreSQL pool error:", err);
});

export const db = drizzle(pool);
export { pool };
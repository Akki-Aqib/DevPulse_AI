import type { Config } from "drizzle-kit";
import { config } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const monorepoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
config({ path: resolve(monorepoRoot, ".env") });

export default {
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  driver: "pg",
  dbCredentials: {
    host: "localhost",
    port: 5432,
    user: "devpulse",
    password: "devpulse",
    database: "devpulse",
  },
  verbose: true,
  strict: true,
} satisfies Config;
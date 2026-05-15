import { config } from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Monorepo root `devpulse-ai/` — `.env` lives here, not under `apps/api/`. */
const monorepoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

config({ path: resolve(monorepoRoot, ".env") });

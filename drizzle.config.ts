import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";

import { getDatabaseUrl } from "./db/connection";

// drizzle-kit runs outside Next.js, so load .env* the same way Next does.
loadEnvConfig(process.cwd());

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    // Migrations need a direct (non-PgBouncer) connection.
    url: getDatabaseUrl("unpooled"),
  },
});

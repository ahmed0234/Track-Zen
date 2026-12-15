import { parseEnv } from "@neon/env";

import neonConfig from "../neon";

// Neon connection strings, read and validated from the env vars `neon deploy`
// / `neon env pull` provide (.env.local locally, project env vars on Vercel).
// Shared by the app's Drizzle client (lib/db.ts) and drizzle.config.ts, so
// the connection settings live in one place.
//
// - "pooled" (DATABASE_URL): the app's query traffic. Goes through PgBouncer.
// - "unpooled" (DATABASE_URL_UNPOOLED): migrations and other session-level
//   work, which PgBouncer's transaction mode doesn't support.
export function getDatabaseUrl(kind: "pooled" | "unpooled"): string {
  const url =
    kind === "pooled"
      ? parseEnv(neonConfig, ["DATABASE_URL"]).postgres.databaseUrl
      : parseEnv(neonConfig, ["DATABASE_URL_UNPOOLED"]).postgres
          .databaseUrlUnpooled;
  return withVerifiedTls(url);
}

// Neon URLs carry `sslmode=require`. pg 8 treats that as `verify-full`
// (encrypted, with the server certificate and hostname checked) but will drop
// to libpq's weaker `require` in pg 9. Pin `verify-full` so it stays secure.
function withVerifiedTls(connectionString: string): string {
  const url = new URL(connectionString);
  url.searchParams.set("sslmode", "verify-full");
  return url.toString();
}

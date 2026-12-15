import "server-only";

import { attachDatabasePool } from "@vercel/functions";
import { defineRelations } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import { getDatabaseUrl } from "@/db/connection";
import * as schema from "@/db/schema";

// Driver: node-postgres (`pg`) Pool on Neon's pooled connection string. This
// is Neon's recommended setup for Next.js on Vercel Fluid compute and other
// long-running Node runtimes: one pool per instance, reused across requests.
// The app can't use the Edge runtime (Cache Components requires Node.js), so
// the HTTP/WebSocket serverless driver isn't needed.
export const relations = defineRelations(schema, (r) => ({
  sites: {
    events: r.many.events(),
  },
  events: {
    site: r.one.sites({ from: r.events.siteId, to: r.sites.id }),
  },
}));

export type Database = NodePgDatabase<typeof relations>;

const globalForDb = globalThis as typeof globalThis & { db?: Database };

function createDb(): Database {
  const pool = new Pool({ connectionString: getDatabaseUrl("pooled") });
  // Log errors on idle clients (for example a dropped connection) instead of
  // letting them crash the process. The pool replaces the client.
  pool.on("error", (error) => {
    console.error("Postgres pool error", error);
  });
  // On Vercel Fluid compute, releases idle clients before the function
  // suspends. Does nothing on other hosts.
  attachDatabasePool(pool);
  return drizzle({ client: pool, relations });
}

// Created on first use, so importing this module needs no env vars (for
// example during `next build`). Cached on globalThis so dev hot reloads reuse
// the pool instead of leaking connections.
export function getDb(): Database {
  globalForDb.db ??= createDb();
  return globalForDb.db;
}

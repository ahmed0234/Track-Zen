import { connection } from "next/server";

import { sites } from "@/db/schema";
import { getDb } from "@/lib/db";

// Database health check: GET /api/health/db
// Queries a schema table through Drizzle, which proves that the connection
// and the applied migrations both work.
export async function GET() {
  // Run at request time. Without this, Cache Components could prerender the
  // response at build time.
  await connection();

  try {
    const siteCount = await getDb().$count(sites);
    return Response.json({ ok: true, siteCount });
  } catch (error) {
    // Log details on the server only. Never send them to the client.
    console.error("Database health check failed", error);
    return Response.json(
      { ok: false, error: "Database unavailable" },
      { status: 503 },
    );
  }
}

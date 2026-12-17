import { connection } from "next/server";

import { sites, workspaceBilling } from "@/db/schema";
import { getDb } from "@/lib/db";

// Database health check: GET /api/health/db
// Queries schema tables through Drizzle, which proves that the connection
// and the applied migrations both work. It reads the newest table too
// (workspace_billing), so a deploy whose migration wasn't applied fails here
// with 503 instead of in the dashboard.
export async function GET() {
  // Run at request time. Without this, Cache Components could prerender the
  // response at build time.
  await connection();

  try {
    const db = getDb();
    const [siteCount] = await Promise.all([
      db.$count(sites),
      db.select({ id: workspaceBilling.workspaceId }).from(workspaceBilling).limit(1),
    ]);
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

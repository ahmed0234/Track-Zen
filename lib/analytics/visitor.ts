import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { eq, lt } from "drizzle-orm";

import { visitorSalts } from "@/db/schema";
import { getDb } from "@/lib/db";

// Today's salt, cached per server instance. Reads hit the database at most
// once per instance per day.
let cached: { day: string; salt: string } | undefined;

async function getDailySalt(): Promise<string> {
  const day = new Date().toISOString().slice(0, 10); // UTC date
  if (cached?.day === day) return cached.salt;

  const db = getDb();
  let [row] = await db
    .select({ salt: visitorSalts.salt })
    .from(visitorSalts)
    .where(eq(visitorSalts.day, day));

  if (!row) {
    // Several instances may race here. ON CONFLICT keeps the first salt and
    // the re-read below makes every instance use it.
    await db
      .insert(visitorSalts)
      .values({ day, salt: randomBytes(32).toString("base64url") })
      .onConflictDoNothing();
    [row] = await db
      .select({ salt: visitorSalts.salt })
      .from(visitorSalts)
      .where(eq(visitorSalts.day, day));
    // Forget yesterday's salt and older: past hashes become irreversible.
    await db.delete(visitorSalts).where(lt(visitorSalts.day, day));
  }

  cached = { day, salt: row.salt };
  return row.salt;
}

// Anonymous visitor key, stable for one site and one UTC day. It can't be
// linked across sites or days, and stores no IP address.
export async function visitorIdFor(input: {
  siteId: string;
  ip: string;
  userAgent: string;
}): Promise<string> {
  const salt = await getDailySalt();
  return createHash("sha256")
    .update(`${salt}\n${input.siteId}\n${input.ip}\n${input.userAgent}`)
    .digest("base64url")
    .slice(0, 22);
}

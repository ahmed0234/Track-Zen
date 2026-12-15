import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Source of truth for the database schema. After changing it, run
// `bun run db:generate` to write a migration, review the SQL in ./drizzle,
// then `bun run db:migrate` to apply it.

// A website tracked by TrackZen.
export const sites = pgTable("sites", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  domain: text().notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type Site = typeof sites.$inferSelect;
export type NewSite = typeof sites.$inferInsert;

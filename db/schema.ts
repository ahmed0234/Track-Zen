import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Source of truth for the database schema. After changing it, run
// `bun run db:generate --name <change>`, review the SQL in ./drizzle, then
// `bun run db:migrate` and `bun run db:check`.
//
// Tenancy model: one shared database. Users live in Clerk only; a site's
// `owner_id` is the Clerk user ID, and every analytics row belongs to exactly
// one site through `events.site_id`. Ownership is never stored on events, so
// it can't drift: it is always derived from the site.

// Kinds of tracked events. Only page views are collected today. New kinds
// (custom events, outbound clicks, …) are added as enum values plus nullable
// columns on `events`, not as new tables.
export const eventType = pgEnum("event_type", ["pageview"]);

export const deviceType = pgEnum("device_type", ["desktop", "mobile", "tablet"]);

// A website registered by a user.
export const sites = pgTable(
  "sites",
  {
    id: uuid().primaryKey().defaultRandom(),
    // Clerk user ID (user_…). A Clerk organization ID can take its place when
    // teams are added, without changing the column.
    ownerId: text("owner_id").notNull(),
    // Public ID used in the tracking snippet (data-site). Random and
    // unguessable, but not a secret: it is visible in the site's HTML.
    trackingId: text("tracking_id").notNull().unique(),
    name: text().notNull(),
    // Normalized hostname without protocol, port, path or leading "www."
    // (e.g. "example.com"). Its subdomains are accepted too.
    domain: text().notNull(),
    // IANA time zone the dashboard uses to group traffic into days.
    timezone: text().notNull().default("UTC"),
    // Master switch. When off, the collect endpoint drops this site's events.
    trackingEnabled: boolean("tracking_enabled").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    // A user can't add the same domain twice. Different users can each add
    // a domain: the collect endpoint checks the page's hostname, and every
    // event lands only on the site whose tracking ID sent it.
    // Also serves "list my sites" (owner_id is the leading column).
    uniqueIndex("sites_owner_domain_key").on(table.ownerId, table.domain),
    check("sites_name_length", sql`char_length(${table.name}) between 1 and 100`),
    check(
      "sites_domain_length",
      sql`char_length(${table.domain}) between 1 and 253`,
    ),
  ],
);

// One row per tracked hit. Append-only: rows are never updated.
export const events = pgTable(
  "events",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    siteId: uuid("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    type: eventType().notNull().default("pageview"),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // Cookie-free visitor key: a hash of a daily-rotating salt, the site, the
    // IP and the user agent. Raw IPs are never stored, and once a day's salt
    // is deleted the hash can't be linked back to anyone.
    visitorId: text("visitor_id").notNull(),
    hostname: text().notNull(),
    pathname: text().notNull(),
    // External referrer host only (null for direct and internal traffic).
    referrerHost: text("referrer_host"),
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    // ISO 3166-1 alpha-2 code, from the hosting platform's geo headers.
    country: text(),
    region: text(),
    city: text(),
    device: deviceType(),
    browser: text(),
    os: text(),
  },
  (table) => [
    // Every dashboard query filters by site and time range.
    index("events_site_time_idx").on(table.siteId, table.occurredAt),
  ],
);

// One random salt per UTC day for visitor hashing. Kept in the database so
// every server instance hashes the same visitor the same way; old salts are
// deleted so past hashes can't be recomputed.
export const visitorSalts = pgTable("visitor_salts", {
  day: date({ mode: "string" }).primaryKey(),
  salt: text().notNull(),
});

export type Site = typeof sites.$inferSelect;
export type NewSite = typeof sites.$inferInsert;
export type Event = typeof events.$inferSelect;
export type NewEvent = typeof events.$inferInsert;

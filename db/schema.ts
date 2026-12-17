import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Source of truth for the database schema. After changing it, run
// `bun run db:generate --name <change>`, review the SQL in ./drizzle, then
// `bun run db:migrate` and `bun run db:check`.
//
// Tenancy model: one shared database. Users and organization memberships live
// in Clerk only. Every site belongs to exactly one workspace (a user's
// personal workspace or a Clerk organization) through `sites.workspace_id`,
// and every analytics row belongs to exactly one site through
// `events.site_id`. Access is never stored on sites or events, so it can't
// drift: it is always derived from the workspace.

// Kinds of tracked events. New kinds are added as enum values plus nullable
// columns on `events`, not as new tables.
// - pageview: a page was opened.
// - cta_click: a call-to-action button or link was clicked (Call now, Book
//   now…). An engagement signal, never counted as a conversion.
// - form_submit: a form was submitted successfully. The only conversion.
// - engagement: how long a page view was in use and how far down it was
//   scrolled. Sent when the visitor leaves or hides the page, possibly more
//   than once per page view (each report is cumulative; see page_key).
export const eventType = pgEnum("event_type", [
  "pageview",
  "cta_click",
  "form_submit",
  "engagement",
]);

// What a conversion asks the visitor to do. Detected by the tracking script
// from the element's text, accessible label and link destination.
export const conversionKind = pgEnum("conversion_kind", [
  "call",
  "booking",
  "consultation",
  "quote",
  "hire",
  "contact",
  "callback",
  // Marked by the website owner with data-tz-cta, or a form whose purpose
  // couldn't be classified.
  "other",
]);

// Where on the page a conversion element sits.
export const elementPlacement = pgEnum("element_placement", [
  "header",
  "navigation",
  "main",
  "sidebar",
  "footer",
  "popup",
  "floating",
]);

export const deviceType = pgEnum("device_type", ["desktop", "mobile", "tablet"]);

// How a visit arrived. Classified on ingestion by lib/analytics/attribution.ts
// from UTM parameters, ad click IDs and the referrer, in that order.
export const trafficChannel = pgEnum("traffic_channel", [
  "direct",
  "organic_search",
  "paid_search",
  "organic_social",
  "paid_social",
  "email",
  // Business listings and directories: Google Business Profile, Yelp…
  "local",
  // AI assistants: ChatGPT, Perplexity, Claude…
  "ai",
  "referral",
  // Tagged with UTM parameters that don't name a known platform or medium.
  "campaign",
]);

// Personal: one per Clerk user, created on first use. Organization: one per
// Clerk organization.
export const workspaceKind = pgEnum("workspace_kind", ["personal", "organization"]);

// A workspace owns websites. Membership and roles are Clerk's (organization
// memberships); this table only links a Clerk user or organization to its
// websites and records the workspace owner, which Clerk's free plan has no
// role for.
export const workspaces = pgTable(
  "workspaces",
  {
    id: uuid().primaryKey().defaultRandom(),
    kind: workspaceKind().notNull(),
    // The Clerk user ID (user_…) of a personal workspace, or the Clerk
    // organization ID (org_…).
    clerkId: text("clerk_id").notNull().unique(),
    // The Clerk user ID of the owner: the user themselves for a personal
    // workspace; the creator (or whoever ownership was transferred to) for an
    // organization. Null when an organization's owner deleted their account:
    // its admins then act as owners.
    ownerUserId: text("owner_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("workspaces_owner_idx").on(table.ownerUserId),
    check(
      "workspaces_clerk_id_kind",
      sql`(${table.kind} = 'personal' and starts_with(${table.clerkId}, 'user_') and ${table.ownerUserId} = ${table.clerkId})
        or (${table.kind} = 'organization' and starts_with(${table.clerkId}, 'org_'))`,
    ),
  ],
);

export type Workspace = typeof workspaces.$inferSelect;

// Paid plans, mapped from the Stripe price's lookup key (lib/plans.ts). Free
// is the absence of a paid subscription, so it has no value here.
export const paidPlan = pgEnum("paid_plan", ["starter", "pro", "business"]);

// A workspace's Stripe billing, one row per workspace that has ever started a
// checkout. The workspace is the billing account (its websites and members
// belong to it). Written only by lib/billing/sync.ts: the customer when the
// first checkout starts, everything else copied from Stripe, which stays the
// source of truth. Plan limits live in code (lib/plans.ts), not here. Card
// data is never stored.
export const workspaceBilling = pgTable("workspace_billing", {
  workspaceId: uuid("workspace_id")
    .primaryKey()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  // cus_…; webhooks find the workspace by it.
  stripeCustomerId: text("stripe_customer_id").notNull().unique(),
  // The subscription that decides the plan (sub_…); null before the first
  // purchase. A canceled subscription stays here until a new one replaces it.
  stripeSubscriptionId: text("stripe_subscription_id"),
  stripePriceId: text("stripe_price_id"),
  // Null when there is no subscription or its price has no known lookup key.
  plan: paidPlan(),
  // Stripe's subscription status (active, trialing, past_due, canceled…),
  // kept as text so a status Stripe adds later can't break the sync.
  status: text(),
  // When the current paid period ends: the next renewal, or the end date
  // after a cancellation.
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
  // Set when the subscription is scheduled to end (cancelled at period end).
  cancelAt: timestamp("cancel_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export type WorkspaceBilling = typeof workspaceBilling.$inferSelect;

// A website registered in a workspace.
export const sites = pgTable(
  "sites",
  {
    id: uuid().primaryKey().defaultRandom(),
    // The workspace the site belongs to. Deleting the workspace deletes its
    // sites and, through them, their analytics.
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    // Clerk user ID (user_…) of whoever added the site. Informational only:
    // access goes through the workspace. (The column keeps its old name.)
    createdBy: text("owner_id").notNull(),
    // Public ID used in the tracking snippet (data-site). Random and
    // unguessable, but not a secret: it is visible in the site's HTML.
    trackingId: text("tracking_id").notNull().unique(),
    name: text().notNull(),
    // Normalized hostname without protocol, port, path or leading "www."
    // (e.g. "example.com"). Its subdomains are accepted too.
    domain: text().notNull(),
    // IANA time zone the dashboard uses to group traffic into days.
    timezone: text().notNull().default("UTC"),
    // Independent collection switches, one per kind of data. The tracking
    // script reads them (GET /api/collect) and sends nothing for a disabled
    // kind; the collect endpoint also drops it, so a switch applies at once.
    trackPageviews: boolean("track_pageviews").notNull().default(true),
    // CTA clicks and successful form submissions.
    trackConversions: boolean("track_conversions").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    // A workspace can't add the same domain twice. Different workspaces can
    // each add a domain: the collect endpoint checks the page's hostname, and
    // every event lands only on the site whose tracking ID sent it.
    // Also serves "list the workspace's sites" (workspace_id leads).
    uniqueIndex("sites_workspace_domain_key").on(table.workspaceId, table.domain),
    check("sites_name_length", sql`char_length(${table.name}) between 1 and 100`),
    check(
      "sites_domain_length",
      sql`char_length(${table.domain}) between 1 and 253`,
    ),
  ],
);

// One row per tracked hit. Append-only: rows are never updated (except once,
// by scripts/backfill-attribution.ts, to fill the attribution columns of rows
// recorded before they existed).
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
    // Attribution. On page views it's set only for entries, the first page
    // view of a visit to the site (a page load from outside it); later page
    // views of the same visit leave it null. On conversions it's the
    // attributed visit: the page's own entry, else the visitor's latest
    // entry that day that wasn't direct, else its direct entry, else null
    // (unknown).
    // How the visit arrived; null on non-entry page views and unknown.
    channel: trafficChannel(),
    // The specific platform ("google", "instagram", "yelp"), an unknown
    // referrer's host, or an unknown utm_source value. Null for direct.
    // Display names are in lib/analytics/attribution.ts.
    source: text(),
    // Which ad click ID the landing URL carried (gclid, fbclid, msclkid…).
    // Only the parameter's name is stored, never its value.
    clickId: text("click_id"),
    // External referrer host only (null for direct and internal traffic).
    referrerHost: text("referrer_host"),
    utmSource: text("utm_source"),
    utmMedium: text("utm_medium"),
    utmCampaign: text("utm_campaign"),
    utmContent: text("utm_content"),
    utmTerm: text("utm_term"),
    // ISO 3166-1 alpha-2 code, from the hosting platform's geo headers.
    country: text(),
    region: text(),
    city: text(),
    device: deviceType(),
    browser: text(),
    os: text(),

    // Conversion events (cta_click, form_submit) only; null for page views.
    // Describe the page element, never the visitor: form field values are
    // never read.
    conversionKind: conversionKind("conversion_kind"),
    // The CTA's text or the form's name, e.g. "Call now", "Contact form".
    elementLabel: text("element_label"),
    elementPlacement: elementPlacement("element_placement"),
    // The page section it sits in, e.g. "Pricing", when one can be named.
    elementSection: text("element_section"),
    // Link destination (tel:, mailto:, or a URL without query string) or the
    // form's action URL.
    elementTarget: text("element_target"),
    // Tag and id, e.g. "a#header-call", "form#contact-form".
    elementSelector: text("element_selector"),

    // Random ID of one page view, made by the tracking script in memory (not
    // stored in the browser, and unrelated to the visitor). Set on page
    // views and their engagement reports, so the two can be joined. Null on
    // rows recorded before engagement tracking existed.
    pageKey: text("page_key"),
    // Engagement reports only. Cumulative for the page view: a later report
    // of the same page_key supersedes an earlier one, so reports take the
    // maximum per page_key and resent or repeated reports can't double count.
    // Time the page was visible and in use (paused after 5 minutes without
    // input), in milliseconds.
    engagedMs: integer("engaged_ms"),
    // Deepest scroll milestone reached: 0, 25, 50, 75 or 100 (percent of the
    // page's height that has been on screen).
    scrollDepth: smallint("scroll_depth"),
  },
  (table) => [
    // Every dashboard query filters by site and time range.
    index("events_site_time_idx").on(table.siteId, table.occurredAt),
    // CTA clicks and form submissions are a small fraction of events: their
    // reports, and the duplicate check on ingestion, read this much smaller
    // index. Queries must use the same literal predicate to hit it.
    index("events_site_action_time_idx")
      .on(table.siteId, table.occurredAt)
      .where(sql`${table.type} in ('cta_click', 'form_submit')`),
    // Entries only: attributing a conversion looks up the visitor's entries.
    index("events_site_visitor_entry_idx")
      .on(table.siteId, table.visitorId, table.occurredAt)
      .where(sql`${table.type} = 'pageview' and ${table.channel} is not null`),
    check(
      "events_scroll_depth_milestone",
      sql`${table.scrollDepth} is null or ${table.scrollDepth} in (0, 25, 50, 75, 100)`,
    ),
    check(
      "events_engaged_ms_range",
      sql`${table.engagedMs} is null or ${table.engagedMs} between 0 and 3600000`,
    ),
    check(
      "events_page_key_length",
      sql`${table.pageKey} is null or char_length(${table.pageKey}) between 8 and 32`,
    ),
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

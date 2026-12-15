# TrackZen

Privacy-friendly website analytics. Users register their websites, add one
script tag, and see page views, visitors, traffic sources, top pages,
countries and devices for each website on its own dashboard.

The current scope is **page-view tracking only**. Click tracking, custom
events and funnels are planned but not built yet. The database schema is
designed so they can be added without a redesign (see [Data model](#data-model)).

Agent and contributor conventions (how code must be written in this repo) are
in [`CLAUDE.md`](CLAUDE.md). This README covers setup, architecture, decisions
and status.

## Stack

- Next.js 16.5 App Router with Cache Components and Partial Prefetching, React 19.3, TypeScript (strict)
- Tailwind CSS v4 and shadcn/ui (Base UI), recharts for charts
- Neon Postgres through Drizzle ORM (1.0 rc) on a node-postgres pool
- Clerk (`@clerk/nextjs` 7) for authentication
- Bun as the package manager

## Getting started

```bash
bun install
bun dev          # http://localhost:3000
```

Environment variables live in `.env.local` (gitignored):

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon pooled connection, used by the app |
| `DATABASE_URL_UNPOOLED` | Neon direct connection, used by migrations |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk |
| `CLERK_WEBHOOK_SIGNING_SECRET` | Verifies Clerk webhooks. **Not set yet** (see [Status](#status-and-next-steps)) |

`neon deploy` (Neon CLI, project linked through the gitignored `.neon` file)
applies `neon.ts` and writes the Neon variables into `.env.local`.

Other commands:

```bash
bun run build        # production build (also type-checks)
bun run lint         # ESLint
bunx tsc --noEmit    # type-check only
bun run db:generate --name <change>   # new migration from db/schema.ts
bun run db:migrate                    # apply migrations
bun run db:check                      # verify migration folder consistency
```

## Architecture

```
app/
  (marketing)/        landing page (static)
  (auth)/             sign-in and sign-up pages (Clerk components)
  dashboard/          sidebar app shell, onboarding, /new, [siteId] overview and settings
  dashboard/actions.ts  Server Actions: create, update, pause/resume, delete a website
  api/collect/        public ingestion endpoint for the tracking script
  api/webhooks/clerk/ deletes a user's websites when their Clerk account is deleted
  api/health/db/      database connectivity check
lib/dal/              Data Access Layer: the only way pages read data
lib/analytics/        ranges, channels, user-agent parsing, visitor hashing
components/dashboard/ dashboard UI (cards, charts, forms, site switcher)
db/schema.ts          schema source of truth; migrations in drizzle/
public/t.js           the tracking script customers install
proxy.ts              Clerk middleware (skips /api/collect)
```

### Data model

- **`sites`**: one row per registered website. `owner_id` is the Clerk user
  ID (users exist only in Clerk; there is no users table). Each site has a
  public `tracking_id` (`tz_` + 14 base62 characters), a `domain`, a reporting
  `timezone` and a `tracking_enabled` flag. A user can't add the same domain
  twice; different users can.
- **`events`**: one row per page view, linked only to `site_id` (deleted with
  the site). Stores path, hostname, external referrer host, UTM source,
  medium and campaign, country, region, city, device, browser and OS. Indexed
  on `(site_id, occurred_at)`. Future event kinds become new `event_type` enum
  values plus nullable columns on this table, not new tables.
- **`visitor_salts`**: one random salt per UTC day, used to count unique
  visitors without cookies.

### Request flow

1. The customer's page loads `t.js`, which sends a page view to
   `POST /api/collect` (text/plain beacon, so no CORS preflight).
2. The endpoint resolves the website from the tracking ID (cached lookup),
   drops the hit if the website is unknown, paused, the page's hostname doesn't
   match the website's domain (or a subdomain), or the visitor is a bot, and
   otherwise inserts the event. Responses: `202` recorded, `204` ignored (reason
   in the `x-trackzen-ignored` header), `400` malformed, `413` too large.
3. Dashboard pages read through `lib/dal/`. `sites.ts` checks ownership and
   returns a branded `OwnedSite`; `analytics.ts` only accepts an `OwnedSite`.
   Aggregates are cached with `'use cache'`, keyed on a data version (latest
   event time plus the current hour or day), so they are never stale. Live
   visitors and recent activity are not cached.

## Installing the tracking script

The dashboard shows each website's snippet on its Settings page:

```html
<script defer src="https://<trackzen-host>/t.js" data-site="tz_XXXXXXXXXXXXXX"></script>
```

Install it **once**, wherever the platform renders something on every page:

| Platform | Where |
| --- | --- |
| WordPress | Site-wide header via a header/footer plugin (e.g. WPCode) or the theme. With `wp_enqueue_script`, which can't add `data-site`, use `https://<host>/t.js?id=tz_…` instead |
| Plain HTML | Every page needs the tag, unless pages share a header include, a static-site generator layout or host-level snippet injection |
| Next.js | Root layout: `next/script` (`<Script src=… data-site=… />`) or a plain `<script defer>` in `<head>` |
| SvelteKit | `src/app.html` (recommended), or `<svelte:head>` in the root `+layout.svelte` |
| Tag managers / URL-only fields | `https://<host>/t.js?id=tz_…` |

What `t.js` counts (verified in real browsers on 2026-12-16 against plain HTML
pages, Next.js 16 and SvelteKit 3):

- One page view per **path**. Full page loads, client-side navigations
  (`pushState`, `replaceState`, Back/Forward) and Back/Forward restores from the
  browser cache are counted. Changes to only the query string or the hash are not.
- Pages prerendered in the background count only when the visitor opens them.
- Installing the snippet twice on a page doesn't double-count.
- The first page view keeps the external referrer and UTM parameters; later
  in-app navigations don't.

Known limits: WordPress "delay JavaScript" optimizations (WP Rocket, LiteSpeed,
Perfmatters, FlyingPress) must exclude the script or visitors who leave without
interacting aren't counted; Cloudflare Rocket Loader can be bypassed with
`data-cfasync="false"`; sites with a Content Security Policy must allow the
TrackZen origin in `script-src` and `connect-src` (Next.js with nonces: use
`next/script` with the `nonce` prop); hash-based routers (`/#/page`) count as
one page; local and preview domains are ignored by the domain check.

## Decisions

- **One shared database, tenant key `owner_id`** (the Clerk user ID). Analytics
  rows never store an owner; the account is always reached through the site.
- **No cookies, no stored IPs.** Visitors are a SHA-256 hash of site, IP, user
  agent and a daily salt. Unique visitors are therefore counted per day, and
  totals over several days are approximate.
- **The tracking ID is public**, so ingestion only accepts pages on the
  website's own domain.
- **Stats caching is data-versioned** instead of time-based, after a bug where
  the first visit cached empty numbers.
- **Reports use the website's time zone** (stored on creation from the
  browser). The "Your websites" sparklines use UTC days to share one axis.
- **Limits:** 50 websites per user; ingestion payloads up to 4 KB.
- **Dashboard scope follows the page-view-only brief:** the Events, Funnels and
  Realtime sections from the design mock were left out until those features exist.
- **Design system:** purple/indigo tokens in `app/globals.css`, contrast-checked
  in light and dark mode; chart colors are a colorblind-validated order.

## Status and next steps

_Status as of 2026-12-16._

Done and verified (type-check, lint on app code, production build, and an
end-to-end browser test of 34 checks covering sign-up, site creation, ingestion,
dashboard numbers, website isolation, settings, deletion and the Clerk webhook):

- Multi-site page-view tracking with per-site tracking ID, status toggle and snippet
- Dashboard: KPI cards, traffic chart (24h to 90d), sources, top pages,
  referrers, countries/devices/browsers/OS, recent activity, website switcher
- Landing, auth and dashboard UI in light and dark mode, responsive
- `t.js` platform compatibility fixes (prerendering, `replaceState`, Back/Forward
  cache, duplicate installs, query-only changes, module and URL-only installs)

Open tasks, roughly in priority order:

1. **Commit the work.** Everything since commit `ec3810d` is uncommitted.
2. **Clerk webhook:** set `CLERK_WEBHOOK_SIGNING_SECRET` and subscribe
   `/api/webhooks/clerk` to `user.deleted` in the Clerk Dashboard. Until then
   the endpoint rejects every request and deleted accounts keep their data.
3. **Per-platform install instructions** on the Settings page (tabs for HTML,
   WordPress, Next.js, SvelteKit, tag managers, with the limits above). Proposed, not started.
4. **Automated tests.** There is no test runner. The end-to-end and `t.js`
   compatibility checks so far were ad hoc scripts outside the repo.
5. **Rate limiting** on `/api/collect`.
6. **Data retention policy** for `events`.
7. **Production deployment:** Vercel (geo data only exists there), a Clerk
   production instance (currently development keys), and confirm which Neon
   branch production uses (the migrations were applied to the default branch).
8. **Confirm the page-view rule:** one view per path (query-only changes not
   counted) was chosen during the compatibility work; revisit if a customer
   site routes by query string.
9. Smaller items: the logo is crimson and clashes with the palette; optionally
   exclude logged-in WordPress admins; in `next dev` only, the Settings page
   sometimes flashes back to its loading skeleton right after loading (not seen
   in production builds, cause unknown).
10. **Later:** click tracking, custom events and funnels; table partitioning
    or rollups when `events` grows; Google Tag Manager-specific testing.

The remaining lint errors (17) are in vendored or generated code
(`.agents/skills`, `components/ui`, `hooks/use-mobile.ts`) and predate this work.

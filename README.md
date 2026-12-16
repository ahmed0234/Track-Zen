# TrackZen

Privacy-friendly website analytics. Users register their websites, add one
script tag, and see page views, visitors, traffic sources, top pages,
countries and devices for each website on its own dashboard.

The same script also records **conversions**: clicks on conversion CTAs (Call
now, Book now, Get a quote, Hire me, Contact us, Schedule a consultation,
Request a callback) and **successful** form submissions, with where on the page
they happened. Each website can turn page views and conversions on or off
independently. Custom events and funnels are not built yet.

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
  dashboard/          sidebar app shell, onboarding, /new, [siteId] overview, conversions and settings
  dashboard/actions.ts  Server Actions: create, update, delete a website, turn page view or conversion tracking on/off
  api/collect/        public ingestion endpoint (POST) and per-site tracking config (GET)
  api/webhooks/clerk/ deletes a user's websites when their Clerk account is deleted
  api/health/db/      database connectivity check
lib/dal/              Data Access Layer: the only way pages read data
lib/analytics/        ranges, channels, user-agent parsing, visitor hashing, conversion labels and sanitizers
components/dashboard/ dashboard UI (cards, charts, forms, site switcher)
db/schema.ts          schema source of truth; migrations in drizzle/
tracker/t.js          source of the tracking script (edit this one)
public/t.js           the script customers install, minified from tracker/t.js by `bun run build`
proxy.ts              Clerk middleware (skips /api/collect)
```

### Data model

- **`sites`**: one row per registered website. `owner_id` is the Clerk user
  ID (users exist only in Clerk; there is no users table). Each site has a
  public `tracking_id` (`tz_` + 14 base62 characters), a `domain`, a reporting
  `timezone`, and two switches: `track_pageviews` and `track_conversions`
  (both default on). A user can't add the same domain twice; different users can.
- **`events`**: one row per page view, CTA click or form submission (`type`:
  `pageview`, `cta_click`, `form_submit`), linked only to `site_id` (deleted
  with the site). Every event stores path, hostname, country, region, city,
  device, browser and OS; page views also store the external referrer host and
  UTM source, medium and campaign. Conversions add nullable columns:
  `conversion_kind` (call, booking, consultation, quote, hire, contact,
  callback, other), `element_label` (button text or form name),
  `element_placement` (header, navigation, main, sidebar, footer, popup,
  floating), `element_section` (nearest section heading or label),
  `element_target` (link destination without query string; phone and email
  links reduced to the number or address) and `element_selector` (tag + id).
  Indexed on `(site_id, occurred_at)`, plus a partial index on the same columns
  `WHERE type <> 'pageview'` for the conversion reports (queries must use that
  literal predicate to hit it). Future event kinds become new `event_type` enum
  values plus nullable columns on this table, not new tables.
- **`visitor_salts`**: one random salt per UTC day, used to count unique
  visitors without cookies.

### Request flow

1. The customer's page loads `t.js`, which first fetches the website's
   switches from `GET /api/collect?id=…` (`{"p":bool,"c":bool}`, cached by the
   browser for 5 minutes; unknown IDs get both off). Events wait in a queue
   until the answer arrives, and kinds that are off are never sent.
2. Page views, CTA clicks and form submissions go to `POST /api/collect`
   (text/plain beacon, so no CORS preflight; `e` is `c` for a click, `f` for a
   form, absent for a page view).
3. The endpoint resolves the website from the tracking ID (cached lookup),
   drops the hit if the website is unknown, the page's hostname doesn't match
   the website's domain (or a subdomain), the visitor is a bot, that kind of
   tracking is off for the website, or (conversions only) the same visitor
   recorded the same conversion on the same page in the last 30 seconds. It
   sanitizes the element fields and inserts the event. Responses: `202`
   recorded, `204` ignored (reason in the `x-trackzen-ignored` header:
   `unknown-site`, `domain-mismatch`, `bot`, `pageviews-disabled`,
   `conversions-disabled`, `duplicate`), `400` malformed, `413` too large.
4. Dashboard pages read through `lib/dal/`. `sites.ts` checks ownership and
   returns a branded `OwnedSite`; `analytics.ts` and `conversions.ts` only
   accept an `OwnedSite`.
   Aggregates are cached with `'use cache'`, keyed on a data version (latest
   event time plus the current hour or day), so they are never stale. Live
   visitors, recent activity and recent conversions are not cached.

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

### CTA clicks and form submissions

No extra setup: the same snippet detects them. Verified on 2026-12-16 with a
65-case browser test on plain HTML, real Next.js 16 (Server Actions,
`useActionState`, `next/link`, toast portals) and SvelteKit (`use:enhance`
with `fail()` and success) apps, and end to end through the real app.

- **CTA clicks** are links and buttons whose text, `aria-label`, `title` or
  destination asks for one of the conversion actions above, plus phone, SMS,
  WhatsApp and email links and booking-service links (Calendly, Cal.com,
  Acuity and others). Navigation-style links ("Contact" in a menu), "Learn
  more", "Read more", "See results" and similar are ignored. Elements added
  after the page loads count too. Repeat clicks on the same CTA during one page
  view count once.
- **Form submissions** count only when the submission succeeds: a native submit
  that the page doesn't cancel, or, for forms submitted with JavaScript, a
  success sign within 20 seconds (a success message, the form being reset,
  removed or hidden, a move to another page, or the success events of Contact
  Form 7, WPForms, Fluent Forms, Formidable, Gravity Forms, Elementor, HubSpot
  and Calendly embeds). An error message or invalid fields cancel it; abandoned
  forms never count. Search, login/password, comment and cart forms are
  ignored. Field values are never read.
- **Location** is the header, navigation, main content, sidebar, footer, a
  popup/dialog, or a floating (fixed) button, plus the nearest section heading.
- Site owners can steer detection with attributes: `data-tz-cta="Name"` marks
  any element as a CTA, `data-tz-ignore` excludes an element or form,
  `data-tz-form="Name"` names a form, `data-tz-section="Name"` names a section.

Known limits of conversion tracking: a form submitted with JavaScript whose
only feedback is clearing the fields counts as a success; full-page form posts
count when they are sent, so a server-side rejection isn't seen; forms inside
cross-origin iframes (other than HubSpot and Calendly) aren't seen; the
Calendly and HubSpot message paths and Ninja Forms weren't tested on live
embeds. Conversion rate is converting visitors divided by page-view visitors,
both from daily visitor hashes, so it is approximate over several days.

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
- **Two tracking switches replace the old `tracking_enabled` flag.** The
  migration renamed it to `track_pageviews` (existing values kept) and added
  `track_conversions`, on by default for new and existing websites. The server
  enforces both switches on every hit; the script also reads them, so
  visitors' browsers don't send data that would be dropped. A change reaches
  visitors within about 5 minutes (browser cache of the config).
- **Conversions live in `events`**, with nullable columns, not in a new table,
  following the data-model rule. They count only what the visitor clearly
  did: one count per CTA per page view, and forms only on visible success.
  The server also drops a repeat of the same conversion within 30 seconds.
- **`t.js` grew from 1.5 KB to 6.6 KB gzipped** (16 KB minified) for click and
  form detection, still without dependencies. The readable source is
  `tracker/t.js`; `bun run build` minifies it with Bun's bundler.
- **Dashboard scope:** Overview and Conversions pages. The Funnels and
  Realtime sections from the design mock were left out until those features exist.
- **Design system:** purple/indigo tokens in `app/globals.css`, contrast-checked
  in light and dark mode; chart colors are a colorblind-validated order.

## Status and next steps

_Status as of 2026-12-16._

Done and verified (type-check, lint on app code, production build, and an
end-to-end browser test of 34 checks covering sign-up, site creation, ingestion,
dashboard numbers, website isolation, settings, deletion and the Clerk webhook):

- **CTA click and form submission tracking** (2026-12-16): schema migration
  `20261216130901_conversions` applied to the default Neon branch; detection
  in `t.js`; ingestion with validation, sanitizing and dedupe; independent
  switches on the Settings page; Conversions page (KPIs with conversion rate,
  stacked trend chart, top CTAs, forms, by location, pages and actions, recent
  conversions) with range filter and website switcher. Verified with a 65-case
  `t.js` browser test, framework runs on real Next.js 16 and SvelteKit apps
  (15/15), the earlier page-view compatibility test (page-view rules
  unchanged), and an end-to-end test of 56 checks against both `next start`
  and `next dev` (real Clerk sign-up, real database, the script on a separate
  customer site, switches, dashboard numbers, ownership, delete cascade,
  light/dark/mobile screenshots).
- Multi-site page-view tracking with per-site tracking ID and snippet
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
4. **Automated tests.** There is no test runner. The end-to-end, `t.js`
   compatibility and conversion-detection checks so far were ad hoc scripts
   outside the repo; the conversion cases (65 CTA/form scenarios) are the first
   candidates to bring in.
5. **Test conversion detection on live third-party forms:** WordPress with
   Contact Form 7, WPForms, Gravity Forms, Elementor and Ninja Forms, and real
   HubSpot and Calendly embeds. These were tested with simulated plugin events
   only.
6. **Rate limiting** on `/api/collect`.
7. **Data retention policy** for `events`.
8. **Production deployment:** Vercel (geo data only exists there), a Clerk
   production instance (currently development keys), and confirm which Neon
   branch production uses (the migrations were applied to the default branch).
9. **Confirm the page-view rule:** one view per path (query-only changes not
   counted) was chosen during the compatibility work; revisit if a customer
   site routes by query string.
10. Smaller items: the logo is crimson and clashes with the palette; optionally
   exclude logged-in WordPress admins; in `next dev` only, the Settings page
   sometimes flashes back to its loading skeleton right after loading (not seen
   in production builds, cause unknown).
11. **Later:** custom events and funnels; per-CTA goals and conversion values; table partitioning
    or rollups when `events` grows; Google Tag Manager-specific testing.

The remaining lint errors (17) are in vendored or generated code
(`.agents/skills`, `components/ui`, `hooks/use-mobile.ts`) and predate this work.

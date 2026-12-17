# TrackZen

Privacy-friendly website analytics. Users register their websites, add one
script tag, and see visitors, sessions, page views, session duration, bounce
rate, scroll depth, traffic sources (channel and exact platform), top pages,
countries and devices for each website on its own dashboard. Every report can
be filtered by channel or platform and date range, and the Sources page
compares them side by side.

The same script records **conversions**, which are **successful form
submissions** only, and **CTA clicks** (Call now, Book now, Get a quote, Hire
me, Contact us, Schedule a consultation, Request a callback) as a separate
engagement metric that never counts as a conversion. Both record where on the
page they happened. Each website can turn page views (with engagement) and
conversions/CTA clicks on or off independently. Custom events and funnels are
not built yet.

Websites live in **workspaces**: every user has a personal workspace, and can
create organization workspaces (Clerk Organizations), invite people by email
(sent through Resend) and give them a role (Owner, Admin, Member). Each
workspace has its own websites and analytics; a switcher in the sidebar moves
between them.

Agent and contributor conventions (how code must be written in this repo) are
in [`CLAUDE.md`](CLAUDE.md). This README covers setup, architecture, decisions
and status.

## Stack

- Next.js 16.5 App Router with Cache Components and Partial Prefetching, React 19.3, TypeScript (strict)
- Tailwind CSS v4 and shadcn/ui (Base UI), recharts for charts
- Neon Postgres through Drizzle ORM (1.0 rc) on a node-postgres pool
- Clerk (`@clerk/nextjs` 7) for authentication, and Clerk Organizations (free plan) for team workspaces
- Resend (HTTP API, no SDK) for invitation emails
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
| `RESEND_API_KEY` | Resend API key, for invitation emails |
| `EMAIL_FROM` | Sender, e.g. `Track Zen <Tracking@ikhtiyaar.com>` (a domain verified in Resend) |
| `STRIPE_API_KEY` | Stripe secret key (`sk_test_…` until launch), server only. See [Subscriptions](#subscriptions-stripe) |
| `STRIPE_WEBHOOK_SECRET` | Verifies Stripe webhooks (`whsec_…`, from the Dashboard endpoint or `stripe listen`) |
| `APP_URL` | Optional. Public URL used in invitation links, e.g. `https://track-zen-three.vercel.app`. Without it: Vercel's production domain on production deployments, the deployment URL on previews, `http://localhost:3000` in development. `.env.local` sets the production URL, so invitations sent from `bun dev` link to production; override it to test invitation links locally |

`neon deploy` (Neon CLI, project linked through the gitignored `.neon` file)
applies `neon.ts` and writes the Neon variables into `.env.local`.

**`.env.local` points at the production database** (the default Neon branch),
and drizzle-kit reads it too: `bun run db:migrate` migrates production. To try
a schema change first, create a Neon branch and put its two URLs in a
temporary `.env.development.local` (it overrides `.env.local` for `next dev`
and drizzle-kit); delete it afterwards.

Other commands:

```bash
bun run build        # production build (also type-checks)
bun run lint         # ESLint
bunx tsc --noEmit    # type-check only
bun run db:generate --name <change>   # new migration from db/schema.ts
bun run db:migrate                    # apply migrations
bun run db:check                      # verify migration folder consistency
```

## Deployment

Production runs on Vercel at https://track-zen-three.vercel.app (no
`vercel.json` needed). Set these in the Vercel project: `DATABASE_URL` (the
**default** Neon branch, which has the migrations), `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`,
`CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SIGNING_SECRET`, `RESEND_API_KEY`,
`EMAIL_FROM`, `STRIPE_API_KEY`, `STRIPE_WEBHOOK_SECRET` and (recommended)
`APP_URL=https://track-zen-three.vercel.app`. `DATABASE_URL_UNPOOLED`
is only used by migrations. The build (`bun run build`) regenerates
`public/t.js` and then runs `next build`. Migrations don't run during the
build: apply them with `bun run db:migrate` before deploying a schema change.
Geo data (country, region, city) only exists on Vercel.

## Architecture

```
app/
  (marketing)/        landing page (prerendered; sections in components/landing/)
  (auth)/             sign-in and sign-up pages (Clerk components), invitations/accept (where invitation links land)
  dashboard/          sidebar app shell, onboarding, /new, members, [siteId] overview, sources, conversions and settings
  dashboard/actions.ts  Server Actions: create, update, delete a website, turn page view or conversion tracking on/off
  dashboard/workspace-actions.ts  Server Actions: create, rename, delete, leave a workspace; invite, resend, revoke, decline; roles, removal, ownership
  api/collect/        public ingestion endpoint (POST) and per-site tracking config (GET)
  api/webhooks/clerk/ deletes a personal workspace when its user is deleted, an organization's when it is deleted
  api/health/db/      database connectivity check
lib/dal/              Data Access Layer: the only way pages read data (workspaces.ts resolves the active workspace and permissions; sessions.ts builds sessions in SQL)
lib/email/            Resend sender and the invitation email
lib/clerk.ts, lib/app-url.ts  Clerk Backend API client; the app's public URL for links
lib/analytics/        ranges, traffic attribution (attribution.ts), traffic filter (filter.ts), user-agent parsing, visitor hashing, conversion labels and sanitizers
components/dashboard/ dashboard UI (cards, charts, forms, site switcher; workspace/ holds the workspace switcher and members UI)
db/schema.ts          schema source of truth; migrations in drizzle/
tracker/t.js          source of the tracking script (edit this one)
public/t.js           the script customers install, minified from tracker/t.js by `bun run build`
proxy.ts              Clerk middleware (skips /api/collect)
scripts/              one-off maintenance scripts (attribution backfill)
```

### Data model

- **`workspaces`**: one row per Clerk user (`kind = personal`, created on
  first use) or Clerk organization (`kind = organization`). `clerk_id` is the
  Clerk user or organization ID (unique); `owner_user_id` is the owner (the
  user themselves for a personal workspace; null for an organization whose
  owner deleted their account, whose admins then act as owners). A check
  constraint keeps `kind`, the ID prefix and the owner consistent. Users and
  memberships exist only in Clerk; there is no users or members table.
- **`sites`**: one row per registered website, in one workspace
  (`workspace_id`, deleted with it). `owner_id` now only records who added it
  (TS name `createdBy`); access never uses it. Each site has a
  public `tracking_id` (`tz_` + 14 base62 characters), a `domain`, a reporting
  `timezone`, and two switches: `track_pageviews` and `track_conversions`
  (both default on). A workspace can't add the same domain twice
  (`sites_workspace_domain_key`); different workspaces can.
- **`workspace_billing`**: one row per workspace that has started a Stripe
  checkout (`workspace_id` primary key, deleted with the workspace): its
  Stripe customer (`stripe_customer_id`, unique) and a copy of its current
  subscription (`stripe_subscription_id`, `stripe_price_id`, `plan`:
  `paid_plan` enum, Stripe's `status`, `current_period_end`, `cancel_at`).
  Written only by `lib/billing/sync.ts`; no row means Free. See
  [Subscriptions](#subscriptions-stripe).
- **`events`**: one row per page view, CTA click, form submission or
  engagement report (`type`: `pageview`, `cta_click`, `form_submit`,
  `engagement`), linked only to `site_id` (deleted with the site). Every event stores path, hostname, country, region, city,
  device, browser and OS. Attribution columns (all nullable): `channel`
  (`traffic_channel` enum), `source` (platform key such as `google`, `yelp`,
  `instagram`, or an unknown referring host or `utm_source`), `click_id` (the
  ad click ID parameter's *name*, e.g. `gclid`; never its value),
  `referrer_host`, and `utm_source`, `utm_medium`, `utm_campaign`,
  `utm_content`, `utm_term`. On a page view they are set only when it is an
  **entry** (see Traffic attribution); on a conversion they hold the source it
  is credited to. Conversions add nullable columns:
  `conversion_kind` (call, booking, consultation, quote, hire, contact,
  callback, other), `element_label` (button text or form name),
  `element_placement` (header, navigation, main, sidebar, footer, popup,
  floating), `element_section` (nearest section heading or label),
  `element_target` (link destination without query string; phone and email
  links reduced to the number or address) and `element_selector` (tag + id).
  Engagement adds three nullable columns: `page_key` (a random ID per page
  view, set on the page view and on its engagement reports, 8–32 characters),
  `engaged_ms` (cumulative engaged time, 0 to 1 hour) and `scroll_depth`
  (deepest milestone reached: 0, 25, 50, 75 or 100), all enforced by check
  constraints. Indexed on `(site_id, occurred_at)`, plus a partial index on
  the same columns `WHERE type in ('cta_click', 'form_submit')` for the
  conversion and CTA reports (queries must use that literal predicate to hit
  it), and a partial index on `(site_id, visitor_id,
  occurred_at) WHERE type = 'pageview' and channel is not null` for looking up
  a visitor's entries (same rule). Future event kinds become new `event_type` enum
  values plus nullable columns on this table, not new tables.
- **`visitor_salts`**: one random salt per UTC day, used to count unique
  visitors without cookies.

### Request flow

1. The customer's page loads `t.js`, which first fetches the website's
   switches from `GET /api/collect?id=…` (`{"p":bool,"c":bool}`, cached by the
   browser for 5 minutes; unknown IDs get both off). Events wait in a queue
   until the answer arrives, and kinds that are off are never sent.
2. Page views, engagement reports, CTA clicks and form submissions go to
   `POST /api/collect` (text/plain beacon, so no CORS preflight; `e` is `c`
   for a click, `f` for a form, `g` for engagement, absent for a page view).
   Each page view carries its page key `i`. The page load's first page view
   carries `n: 1`, the referrer `r` and `q`, the landing URL's campaign
   parameters (UTM tags and click IDs only); later page views of the same page
   load carry `n: 0`. Conversions carry `r` and `q` too. An engagement report
   carries the page key `i`, engaged milliseconds `m` and scroll milestone `d`.
3. The endpoint resolves the website from the tracking ID (cached lookup),
   drops the hit if the website is unknown, the page's hostname doesn't match
   the website's domain (or a subdomain), the visitor is a bot, that kind of
   tracking is off for the website (engagement follows the page view switch), or (conversions only) the same visitor
   recorded the same conversion on the same page in the last 30 seconds. It
   sanitizes the element fields, attributes the event (see Traffic
   attribution) and inserts it. Responses: `202`
   recorded, `204` ignored (reason in the `x-trackzen-ignored` header:
   `unknown-site`, `domain-mismatch`, `bot`, `pageviews-disabled`,
   `conversions-disabled`, `duplicate`), `400` malformed, `413` too large.
4. Dashboard pages read through `lib/dal/`. `workspaces.ts` resolves the
   active workspace from the Clerk session and the user's role in it;
   `sites.ts` returns only the active workspace's sites, as a branded
   `OwnedSite`; `analytics.ts`, `engagement.ts` and
   `conversions.ts` only accept an `OwnedSite`. Sessions are built at query
   time by `sessions.ts` (see Sessions, engagement and filtering).
   Aggregates are cached with `'use cache'`, keyed on a data version (latest
   event time plus the current hour or day), so they are never stale. Live
   visitors, recent activity and recent conversions are not cached.

### Workspaces, roles and invitations

- **Workspace = Clerk's active organization.** No active organization means
  the personal workspace. The server reads it from the signed session token
  (`auth()`: `orgId`, `orgRole`) on every request, so URLs and forms can't
  choose another workspace. A site outside the active workspace is a 404, even
  for a member of its workspace, until they switch.
- **Switcher** (sidebar): personal workspace, organizations, pending
  invitations (Accept / Decline) and Create workspace. Switching calls Clerk's
  `setActive`, then reloads the dashboard with a full page load: a client-side
  navigation reused cached pages of the previous workspace.
- **Roles.** Clerk's free plan has `org:admin` and `org:member`; TrackZen adds
  the owner (`workspaces.owner_user_id`, shown in Clerk's organization public
  metadata for the UI only).

  | | Member | Admin | Owner |
  |---|---|---|---|
  | View websites and analytics | ✓ | ✓ | ✓ |
  | Add, edit, delete websites and tracking switches | | ✓ | ✓ |
  | Invite members, resend/revoke invitations, remove members, rename | | ✓ | ✓ |
  | Invite admins, change roles, remove admins | | | ✓ |
  | Transfer ownership, delete the workspace | | | ✓ |

  Every rule is in `can()` (`lib/dal/workspaces.ts`) and checked by the
  Server Action; the UI only hides what isn't allowed. Actions that manage
  people re-read the user's role from Clerk instead of the session token
  (which can be up to a minute old). Organizations get `admin_delete_enabled =
  false`, so only the owner can delete one, through TrackZen. The owner can't
  leave; they transfer ownership (the new owner becomes an admin in Clerk).
- **Invitations.** `inviteMember` refuses existing members, an address that
  already has a pending invitation (Resend is offered instead), more than 50
  pending invitations, and invitations past Clerk's member limit (5 per
  organization by default, counting pending invitations). It creates the Clerk
  invitation with `notify: false` (no Clerk email; a Backend API option the
  SDK's types omit), 7-day expiry and `redirect_url =
  <APP_URL>/invitations/accept?org=<id>`, then sends TrackZen's email through
  Resend with an idempotency key. If the email fails, the invitation is revoked.
  Resend (at most once a minute) revokes and creates a new invitation with a
  new link and expiry; expired invitations can be resent too.
- **Accepting.** Clerk checks the link and sends the invitee to
  `/invitations/accept` with a ticket: new users go to sign-up, existing users
  to sign-in (the ticket verifies the email and creates the membership), then
  the workspace becomes active. Signed-in users accept or decline from the
  switcher. Clerk's browser API can't decline, so `declineInvitation` revokes
  the invitation after checking it is one of the user's own pending ones.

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
- Only the first page view of a page load carries the referrer and campaign
  parameters (see Traffic attribution).

### Sessions, engagement and filtering

Verified on 2026-12-17 in Edge (see Status). What `t.js` measures per page
view, sent as cumulative reports tied to the page view's key, so a lost or
repeated report never double-counts (the dashboard takes each page view's
highest values):

- **Engaged time**: time the tab is visible, paused after 5 minutes without
  input (pointer, keys, wheel, touch, scroll) and capped at 1 hour per page
  view. Hidden-tab time is never counted.
- **Scroll depth**: the deepest milestone reached, 25, 50, 75 or 100% of the
  page (100% = within 2 pixels of the end). A page that fits on screen counts
  as read to the end; apps that scroll an inner element (a full-height
  `overflow: auto` container) are measured on that element.
- **When reports are sent**: when the tab is hidden, when the page is left
  (`pagehide`), and before each single-page-app navigation's new page view.
  A report that adds nothing new is skipped.

A **session** is a visitor's run of page views with no gap over 30 minutes
of inactivity (a page view's activity ends when its engaged time does). It
is credited to its entry's source; a session that starts direct keeps the
visitor's earlier non-direct source from the same day, the same rule as for
conversions. Sessions are computed in SQL from the stored events
(`lib/dal/sessions.ts`), so late engagement reports and history are always
included. Because visitors are daily hashes, sessions end at UTC midnight.

- **Avg. session duration**: total engaged time per session, over the
  sessions that sent at least one engagement report (sessions from browsers
  with the old script, or that left before any report, are left out of
  duration and bounce rate rather than counted as 0).
- **Bounce rate**: share of those sessions with one page view and under 10
  seconds of engagement.
- **Pages per session**, and **scroll depth** as the share of measured page
  views that reached each milestone (Overview), per page in Top pages.

**Filtering.** The traffic picker (Overview, Sources, Conversions) and every
channel/source row link set `?channel=` and/or `?source=` in the URL, kept
when the date range changes. Page-view reports then show only page views from
sessions credited to that channel/platform; conversions and CTA clicks use
the source each was credited to. A platform alone (e.g. Google) covers all of
its channels; "Unknown" shows conversions with no credited source. Live
visitors and Recent activity are never filtered. The **Sources** page
compares every channel and platform: visitors, sessions, change against the
previous period, pages per session, average duration, bounce rate, CTA
clicks, conversions and conversion rate. Date ranges are the presets (24
hours, 7, 30, 90 days); custom ranges aren't built.

### Traffic attribution

Every visit's entry is classified as a **channel** (Direct, Organic search,
Paid search, Organic social, Paid social, Email, Business listings, AI
assistants, Referral, Other campaigns) and a specific **source** (Google Ads,
Google Search, Google Business Profile, Yelp, Instagram, Facebook, X,
LinkedIn, TikTok, YouTube, Bing, ChatGPT, a referring site…). The rules live
in `lib/analytics/attribution.ts`, in this order:

1. **UTM tags** (`utm_source` names the platform, `utm_medium` the channel;
   `cpc`/`paid…` mediums are paid, `social`, `email`, `local` are what they
   say). Unknown sources keep their own name, under Other campaigns, or the
   channel the medium names.
2. **Ad click IDs**: `gclid`, `gbraid`, `wbraid`, `dclid` = Google Ads;
   `msclkid` = Microsoft Ads; `ttclid`, `li_fat_id`, `twclid`, `sccid`,
   `epik` = paid social on TikTok, LinkedIn, X, Snapchat, Pinterest.
3. **Referrer host**: search engines, social networks, Yelp and other
   directories, AI assistants, webmail; anything else external is a Referral.
4. `fbclid` alone = "Facebook or Instagram" (organic social: Meta adds it to
   every outbound link, so it doesn't prove an ad); `igshid` = Instagram.
5. Nothing at all on the page load = Direct.

Referrers from the site's own domain or subdomains are internal. A page view
is an **entry** when it starts a page load from outside: a multi-page site's
next page (internal referrer) and SPA navigations are not entries.

A **conversion** is credited, when it's recorded, to the page load's own
source if it has one, otherwise to the visitor's latest non-direct entry that
day (a later direct revisit doesn't override Instagram), otherwise Direct if
the page load came from nowhere, otherwise **Unknown**. "Visitor" is the
daily hash, so attribution doesn't span days or devices. Nothing is guessed:
Google Business Profile, for example, is only recognized from a tagged link,
because Google sends it as an ordinary Google search.

**Limits.** Instagram, TikTok, LinkedIn and email apps often open links
without a referrer, so untagged visits from them look direct. Google hides
search terms. The Settings page's **Tracking links** card builds tagged links
per platform (Instagram bio and stories, Facebook, X, LinkedIn, TikTok,
YouTube, Google Business Profile, Yelp, email, custom) and gives the URL
parameter templates for Meta, TikTok and LinkedIn ads; Google and Microsoft
Ads need only auto-tagging. The script reads the campaign parameters from the
page's original URL (Navigation Timing), so sites that remove them from the
address bar early are still attributed.

Events recorded before attribution existed were filled in once with
`bun run db:backfill-attribution` (`--dry-run` to preview): the first page
view of each visitor-day, and those with a stored referrer or UTM tags, became
entries, and conversions took the latest entry before them. Click IDs weren't
stored before, so old ad clicks are classified from referrer and UTM only. It
only touches rows whose `channel` is null, so it is safe to run again.

### CTA clicks and form submissions

No extra setup: the same snippet detects them. **Only successful form
submissions are conversions.** CTA clicks are shown beside them as an
engagement metric (their own KPI, chart series, cards and columns) and are
never added to conversion counts or the conversion rate. Verified on 2026-12-16 with a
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
embeds. Conversion rate is visitors who submitted a form divided by
page-view visitors, both from daily visitor hashes, so it is approximate over
several days.

Known limits: WordPress "delay JavaScript" optimizations (WP Rocket, LiteSpeed,
Perfmatters, FlyingPress) must exclude the script or visitors who leave without
interacting aren't counted; Cloudflare Rocket Loader can be bypassed with
`data-cfasync="false"`; sites with a Content Security Policy must allow the
TrackZen origin in `script-src` and `connect-src` (Next.js with nonces: use
`next/script` with the `nonce` prop); hash-based routers (`/#/page`) count as
one page; local and preview domains are ignored by the domain check, and so
are Vercel deployment URLs (`<project>-<hash>.vercel.app`) unless they are a
subdomain of the registered domain. Ad blockers, including Brave's built-in
Shields, block the script's requests, so those visitors aren't counted. When
"no data arrives", check the browser's Network tab for `collect` first: a
blocked request means an ad blocker; a `204` response names the reason in its
`x-trackzen-ignored` header.

## Decisions

- **One shared database, tenant key `sites.workspace_id`** (see Workspaces).
  Analytics rows never store a workspace or user; the tenant is always reached
  through the site.
- **No cookies, no stored IPs.** Visitors are a SHA-256 hash of site, IP, user
  agent and a daily salt. Unique visitors are therefore counted per day, and
  totals over several days are approximate.
- **The tracking ID is public**, so ingestion only accepts pages on the
  website's own domain.
- **Stats caching is data-versioned** instead of time-based, after a bug where
  the first visit cached empty numbers.
- **Reports use the website's time zone** (stored on creation from the
  browser). The "Your websites" sparklines use UTC days to share one axis.
- **Limits:** websites and people per workspace and report history follow the
  workspace's plan (`lib/plans.ts`, see [Subscriptions](#subscriptions-stripe));
  10 owned organization workspaces per user; 50 pending invitations per workspace; members per organization follow
  Clerk's limit (5 by default, up to 20 on the free plan); ingestion payloads
  up to 4 KB.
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
- **`t.js` grew from 1.5 KB to 7.8 KB gzipped** for click and form
  detection, attribution and engagement, still without dependencies. The readable source is
  `tracker/t.js`; `bun run build` minifies it with Bun's bundler.
- **Dashboard scope:** Overview, Sources and Conversions pages. The Funnels and
  Realtime sections from the design mock were left out until those features exist.
- **Country flags** next to visitor locations come from the stored ISO country
  code: two regional indicator letters make the flag emoji, and only the 258
  codes that have a flag get one (missing, invalid or old codes show none).
  Windows can't draw flag emoji, so a self-hosted flag-only font is used
  everywhere: `assets/fonts/twemoji-country-flags.woff2` (78 KB, not
  preloaded, downloaded only when a flag is on screen). Flag artwork:
  [Twemoji](https://github.com/twitter/twemoji), CC-BY 4.0, via
  [country-flag-emoji-polyfill](https://github.com/talkjs/country-flag-emoji-polyfill)
  (MIT); license in `assets/fonts/twemoji-country-flags.LICENSE.md`.
- **Attribution is computed at ingestion and stored on each event**, not
  joined at query time: reports stay simple, and a conversion keeps the source
  it was credited to. Entries are marked by the script (`n`), because only the
  browser knows whether a page view started a page load. Sessions are the
  cookie-free visitor-day; last non-direct touch within it wins.
  `lib/analytics/channels.ts` (referrer-only grouping) was replaced by
  `attribution.ts`.
- **Conversions are form submissions only** (2026-12-17). CTA clicks stay
  `cta_click` events and are reported separately as engagement. No data
  changed: old CTA clicks simply stopped counting as conversions.
- **Engagement is a new `engagement` event, cumulative per page view**
  (`page_key`), not an update of the page view row: ingestion stays
  insert-only, reports can repeat or arrive out of order safely, and the
  dashboard takes the highest value per page view.
- **Sessions are computed at query time** (30 minutes of inactivity), not
  stored: no session table to keep consistent, late engagement reports are
  included, and the rule can change without migrating data. The cost is a
  heavier query, cached like every other report; rollups are the fallback if
  sites grow large.
- **Filters apply to sessions, not single page views**: picking Instagram
  shows every page of Instagram visits, not only their landing pages.
- **Teams use Clerk Organizations on the free plan** (2026-12-17). Clerk
  already holds identities, memberships, signed invitation links and the
  active organization in the session; copying memberships into Postgres would
  only add a second source of truth. Custom roles (a real Owner or Viewer
  role) need a paid Clerk add-on, so the owner is TrackZen's own column.
- **Workspaces are a table, not an ID in `sites.owner_id`**: a foreign key
  with `on delete cascade` from workspace to sites to events, and a place for
  the owner. Existing websites moved into their owner's personal workspace
  (migration `workspaces_backfill`).
- **Invitation emails are TrackZen's own** (Resend over `fetch`, no SDK):
  `notify: false` stops Clerk's email, and the link is Clerk's signed
  invitation URL, so Clerk still enforces expiry, single use and the email
  address.
- **Design system:** purple/indigo tokens in `app/globals.css`, contrast-checked
  in light and dark mode; chart colors are a colorblind-validated order.
- **The landing page is always dark and set in Manrope** (2026-12-17), unlike
  the app (theme toggle, League Spartan headings). It tells one story: the
  hero's working miniature dashboard, then one chapter per question a website
  owner asks (traffic, sources, pages, visitors, conversions, which marketing
  works), each answered with a close-up of the dashboard. All numbers are one
  made-up example site (`components/landing/data.ts`, labelled "example
  data") and only show metrics the product really reports. No testimonials,
  customer counts, pricing or integrations that don't exist.

## Status and next steps

_Status as of 2026-12-17._ Everything below is built and was verified as
described; nothing is committed since `269de14` (conversions), and the
workspaces and engagement work is **not deployed** (see open task 2).

- **Dashboard redesign** (2026-12-18): dark-first violet palette with the
  logo's crimson as one "signal" accent (violet into crimson: active nav, the
  traffic line, upgrade buttons, current plan, purchase success); raised,
  lit-from-above surfaces (`shadow-card`, `shadow-float`), `rounded-2xl`
  cards and `rounded-3xl` page header panels; a plan card in the sidebar
  (plan, website usage, upgrade); plain-language explanations on every
  overview metric (`InfoTip`); website switcher with live/paused dots (and
  switching from Sources now stays on Sources); billing page with usage
  meters, limit-first plan cards and a comparison table; a success screen
  after purchase; and a full-screen "plan limit" screen on Add website
  (`components/dashboard/plan-limit.tsx`: a CSS/SVG 3D scene, benefits
  computed from `lib/plans.ts`, cases for Free, team workspaces, Starter/Pro
  and Business, owner or not; checked in screenshots in both themes and at
  375px). Verified: type-check, lint, and every dashboard route
  rendering under `next dev` without errors. **Not yet reviewed signed in**
  in both themes and at mobile width.
- **Stripe subscriptions** (2026-12-17): Free, Starter, Pro and Business
  plans per workspace, hosted Checkout, billing portal, signed webhook with
  one idempotent sync, plan limits enforced in Server Actions and the collect
  endpoint, Plan & billing page and upgrade prompts. See
  [Subscriptions](#subscriptions-stripe). Verified: type-check, lint and the
  production build, and the Stripe account's prices, lookup keys and webhook
  endpoint through the API. Migration applied to production on 2026-12-17;
  with `next dev`, `/api/health/db` and `/api/collect` (which joins the new
  table) answer 200, and a Free personal workspace's one website collects.
  `app/dashboard/error.tsx` now contains a failing dashboard page inside the
  shell (with Try again). **Not yet run end to end**: no purchase made, and
  the Customer Portal isn't configured (open task 1).

- **Landing page redesign** (2026-12-17): dark, story-led landing page at `/`
  with an interactive dashboard preview (range tabs, chart tooltip with
  keyboard support), source explorer, and sections for traffic, sources,
  pages and scroll depth, visitors, conversions, source comparison, setup,
  privacy and teams. Section links in a new floating header (mobile menu
  included); the auth pages keep `SiteHeader`. Verified with `next dev` in
  Edge at 1440, 820 and 390 px: no console or hydration errors, 11 interaction
  checks (tabs, tooltip, source highlight, section links, mobile menu, the
  user's light theme restored on leaving the page and dark again on Back,
  reduced motion), and the production build.
- **Team workspaces** (2026-12-17): migrations `20261216210233_workspaces`,
  `20261216210240_workspaces_backfill` and `20261216210250_workspaces_required`
  (applied to production on 2026-12-17: its one website moved into its owner's
  personal workspace; **the code is not deployed yet**). Personal
  and organization workspaces, switcher, Members page, roles, invitations by
  email (Resend), accept/decline, resend/revoke, ownership transfer, leave and
  delete. Verified with `next dev` in Edge against the Clerk development
  instance: workspace creation and switching, a real invitation email through
  Resend (one, to Resend's test inbox), duplicate refused, invitation link for
  an existing user (signs in, joins, opens the workspace's website), member
  restrictions in the UI and on Server Actions called directly (refused, data
  unchanged), 404s for websites outside the active workspace, decline from the
  switcher, members list, the personal workspace's analytics unchanged, no
  browser or server errors; type-check, lint and production build. Not tested:
  the sign-up path of an invitation link (Clerk's bot protection blocks
  automated sign-ups), role changes, transfer, leave, delete and expiry.

- **Scroll depth, session duration, forms-only conversions and source
  filtering** (2026-12-17): migration `20261216184515_engagement` (new
  `engagement` event type, `page_key`/`engaged_ms`/`scroll_depth` columns with
  check constraints, conversion index now `events_site_action_time_idx`).
  **It is already applied to the production (default) Neon branch**: it was
  meant for a test branch, but drizzle-kit read `.env.local`. It is additive
  and the deployed code works with it; the old code's conversion queries just
  lose their partial index until this code is deployed. Engagement tracking in
  `t.js`; sessions, duration, bounce rate, pages per session and scroll depth
  on Overview; Top pages with time and 75% scroll; Sources page; traffic
  filter on Overview, Sources and Conversions; Conversions page reworked so
  only forms are conversions. Verified on a Neon test branch with `next dev`
  in Edge: 9 scripted visitors (Instagram UTM multi-page, Google Ads gclid
  with a CTA click and a form, Google search SPA, Yelp bounce, direct reader
  scrolling to the end, hidden tab (emulated: automated browsers never hide
  pages), idle cutoff, inner-scroll app layout, mobile page that fits on
  screen), events checked in the database, then 30 dashboard checks (all KPIs,
  scroll shares, filters by link, picker and URL, range change keeping the
  filter, Conversions and Sources pages, light/dark/mobile) and backdated
  sessions checking the 30-minute rule and carried-forward source. No browser
  errors. Not re-run this time: the 65-case conversion-detection suite and the
  Next.js/SvelteKit framework runs (detection code wasn't changed).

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
- **Traffic attribution** (2026-12-16): migration `20261216161111_attribution`
  applied to the default Neon branch (shared with production; additive) and
  existing events backfilled; channel and source detection for entries and
  conversions; Overview Traffic sources (by channel), Top sources (sources,
  campaigns, referrers) and per-row sources in Recent activity; Conversions
  By source and Campaigns cards and a Source column; Tracking links generator
  in Settings. Verified with 45 classifier cases, a 34-check end-to-end
  browser test on `next dev` (UTM links, Google Ads gclid, Google/Instagram/
  Yelp/ChatGPT/blog referrers, a site that strips UTM from its URL, multi-page
  and SPA navigation, last non-direct touch, old-script payloads, edge cases,
  dashboard and generator), and the existing suites again (65 `t.js` cases,
  56 conversion end-to-end checks).
- **Country flags** beside visitor locations in Recent activity, Audience →
  Countries and Recent conversions (2026-12-16). Verified in Edge on Windows
  (flags drawn by the font, not as letters) in light and dark mode and on
  mobile; invalid and unknown codes show no flag.
- **Deployed to Vercel** (2026-12-16). Page views and a CTA click from a
  separate Next.js test site (https://greenridge-roofing.vercel.app) were
  recorded in production under the right website. That site still holds 3
  test events (Edge on Windows, 15:31 to 15:34 UTC).
- Multi-site page-view tracking with per-site tracking ID and snippet
- Dashboard: KPI cards, traffic chart (24h to 90d), traffic sources, top pages,
  top sources, countries/devices/browsers/OS, recent activity, website switcher
- Landing, auth and dashboard UI in light and dark mode, responsive
- `t.js` platform compatibility fixes (prerendering, `replaceState`, Back/Forward
  cache, duplicate installs, query-only changes, module and URL-only installs)

Open tasks, roughly in priority order:

**Where the 2026-12-18 session ended:** the redesign, the plan-limit screen and
the missing-customer fix are **uncommitted**. The user has added the env vars
in Vercel, but production still answered the webhook probe with 500, because
env changes apply only after a new deployment. Next session:
1. Commit and push.
2. Confirm that an unsigned `POST /api/webhooks/stripe` on production answers
   400, not 500.
3. Turn on plan switching in the Stripe portal (still off).
4. Do one 4242 test purchase on production and check that the webhook
   deliveries show 200.
5. Review the redesign signed in, in both themes and at phone width.

1. **Finish and ship Stripe subscriptions** (code done, see
   [Subscriptions](#subscriptions-stripe)):
   - done 2026-12-17: migration `20261217181356_workspace_billing` applied to
     production, after the code had been pushed without it (`relation
     "workspace_billing" does not exist` in the dashboard). Apply migrations
     before pushing code that needs them; `/api/health/db` now reads
     `workspace_billing` too, so a missing migration answers 503 there;
   - production-readiness review 2026-12-18 (test mode): Checkout sessions
     for all three plans (amounts 399/599/1000), purchase, upgrade, renewal,
     failed renewal (`past_due` keeps the plan), cancel at period end and
     cancellation all map to the right plan, run through Stripe with a test
     clock; the webhook rejects missing, forged, altered and replayed
     signatures and accepts valid ones (production build); 9 of 9 migrations
     are on production. Found and still open: **production's webhook answers
     500 "Webhook not configured"** (`STRIPE_WEBHOOK_SECRET`, and likely
     `STRIPE_API_KEY`, missing in Vercel), and the portal's **plan switching
     is off** (existing subscribers can't change plan). Fixed: a Stripe
     customer missing with the current key (a test-mode customer after the
     switch to live keys, or one deleted in the Dashboard) used to break
     Choose plan, Manage billing and workspace deletion; the row is now
     forgotten and a new customer created (`isMissingCustomer`,
     `forgetStripeCustomer`);
   - Stripe Dashboard: portal plan switching, business name, Smart Retries and
     emails (checklist items 3 to 5);
   - Vercel: add `STRIPE_API_KEY` and `STRIPE_WEBHOOK_SECRET`, then redeploy;
     `POST /api/webhooks/stripe` without a signature must then answer 400,
     not 500;
   - test a full purchase with `4242 4242 4242 4242`, a plan switch, a
     cancellation and a failed payment (`4000 0000 0000 0341`), and check the
     webhook deliveries in the Dashboard;
   - optionally raise Clerk's organization member limit to 20 (Pro allows 10
     people, Business 20; Clerk's default is 5);
   - after the deploy, existing team workspaces are on Free: their websites
     pause and they can't invite anyone until their owner picks a plan;
     personal workspaces with more than one website keep the oldest one
     tracking.
2. **Deploy the uncommitted work** (workspaces and engagement). All its
   migrations are already on production, so until this deploy the live site
   can't add websites (the new `workspace_id` column is required); viewing and
   tracking still work.
   - Vercel: add `RESEND_API_KEY`, `EMAIL_FROM` and `APP_URL`; confirm
     `CLERK_WEBHOOK_SIGNING_SECRET` is set.
   - Clerk Dashboard: subscribe `/api/webhooks/clerk` to `user.deleted` and
     `organization.deleted` (until then deleted accounts and organizations keep
     their data; the webhook only cleans up, nothing is synced); optionally
     raise the member limit from 5 to 20 (free).
   - After deploying, run `bun run db:backfill-attribution` once more to fill
     events the old production code recorded meanwhile. Visitors' browsers
     cache the old `t.js` for up to a day; until then their visits have no
     engagement data, their page views on multi-page sites can't be marked as
     entries, and their conversions are credited from earlier entries only.
3. **Clerk production instance:** production still uses development keys
   (`pk_test_…`). A production instance needs a custom domain added in both
   Clerk and Vercel, and Organizations enabled there with **Membership
   optional** (personal workspaces need it).
4. **Test the untested workspace paths:** the sign-up path of an invitation
   link, role changes, ownership transfer, leave, delete and expiry.
5. **Per-platform install instructions** on the Settings page (tabs for HTML,
   WordPress, Next.js, SvelteKit, tag managers, with the limits above). Proposed, not started.
6. **Automated tests.** There is no test runner. The end-to-end, `t.js`
   compatibility and conversion-detection checks so far were ad hoc scripts
   outside the repo; the conversion cases (65 CTA/form scenarios) are the first
   candidates to bring in.
7. **Test conversion detection on live third-party forms:** WordPress with
   Contact Form 7, WPForms, Gravity Forms, Elementor and Ninja Forms, and real
   HubSpot and Calendly embeds. These were tested with simulated plugin events
   only.
8. **Rate limiting** on `/api/collect`.
9. **Data retention policy** for `events`.
10. **Confirm the page-view rule:** one view per path (query-only changes not
   counted) was chosen during the compatibility work; revisit if a customer
   site routes by query string.
11. Smaller items: optionally
   exclude logged-in WordPress admins; in `next dev` only, the Settings page
   sometimes flashes back to its loading skeleton right after loading (not seen
   in production builds, cause unknown).
12. **Custom date ranges** and comparing two arbitrary periods (only presets
   and "vs previous period" exist).
13. **Later:** custom events and funnels; per-CTA goals and conversion values; table partitioning
    or rollups when `events` grows; Google Tag Manager-specific testing.

The remaining lint errors (17) are in vendored or generated code
(`.agents/skills`, `components/ui`, `hooks/use-mobile.ts`) and predate this work.

### Subscriptions (Stripe)

**Status: implemented 2026-12-17, not migrated or deployed yet** (see open
task 1). Stripe was chosen over Clerk Billing; the app stays on Clerk's free
plan. Stripe runs in test mode (a sandbox) until launch.

**Plans** (`lib/plans.ts`, the only place limits are defined). Billing is per
workspace: the workspace is the billing account, because its websites and
members belong to it.

| | Free | Starter | Pro | Business |
| --- | --- | --- | --- | --- |
| Price | $0 | $3.99/month | $5.99/month | $10/month |
| Websites | 1, personal workspace only | 3 | 10 | 50 |
| People per team workspace (owner and pending invitations included) | just you | 3 | 10 | 20 |
| Report history (date ranges offered) | 30 days | 90 days | 90 days | 90 days |
| Stripe lookup key | none | `starter_monthly` | `pro_monthly` | `business_monthly` |

Every plan has all analytics features (traffic, sources, engagement,
conversions). A team workspace on Free can't add websites or invite anyone:
otherwise anyone could create workspaces for unlimited free websites. Clerk's
own organization limit (5 by default; up to 20 on Clerk's free plan) still
applies, so raise it in the Clerk Dashboard for Pro and Business to be usable
in full.

**How it works.**

- **Stripe objects.** Three products, each with one monthly price, created in
  the Stripe Dashboard. Code finds a price by its lookup key
  (`priceIdForPlan` in `lib/stripe.ts`, cached for an hour) and maps a
  subscription's price back to a plan by the same key, so the same code works
  in test and live mode. To change a price, create a new price in the
  Dashboard and move the lookup key to it.
- **Data:** `workspace_billing`, one row per workspace that has started a
  checkout (primary key `workspace_id`, cascade delete; `stripe_customer_id`
  unique). It copies Stripe's state: subscription and price IDs, `plan`,
  Stripe's `status`, `current_period_end`, `cancel_at`. Card data is never
  stored.
- **Effective plan** (`effectivePlanId`): the row's plan while the status is
  `active`, `trialing` or `past_due` (the grace period is Stripe's retry
  window); anything else is Free. `getWorkspacePlan()` (`lib/dal/billing.ts`)
  reads it fresh on every request (one primary-key lookup), so no cache tags
  are involved on the dashboard.
- **Checkout** (`choosePlan` in `app/dashboard/billing-actions.ts`). The
  browser sends only a plan name, checked against `PAID_PLAN_IDS`. The action
  requires `billing:manage` (the owner, with the role fetched fresh from
  Clerk), takes the workspace from the session, syncs from Stripe first, and
  then:
  - for a workspace with no live subscription, creates a Stripe customer if
    needed (idempotency key per workspace; owner's email; `workspaceId` in its
    metadata), expires the customer's other open checkouts so two tabs can't
    pay twice, and redirects to hosted Checkout (`mode: subscription`,
    `client_reference_id` = workspace ID);
  - for a workspace that already pays, redirects to the billing portal's
    "confirm plan switch" page (`subscription_update_confirm`), falling back
    to the portal's home page.
- **Return from Checkout** (`/dashboard/billing?checkout=success&session_id=…`).
  The return proves nothing: `confirmCheckout` retrieves the session from
  Stripe, checks its `client_reference_id` is the active workspace, and syncs
  at once so the plan shows without waiting for the webhook. A cancelled
  checkout returns to `?checkout=canceled`. Return URLs use `returnUrl()`
  (`lib/app-url.ts`): localhost in development, `appUrl()` otherwise.
- **Billing portal** (`openBillingPortal`): card updates, invoices, plan
  switches and cancelling, all hosted by Stripe.
- **Webhook `POST /api/webhooks/stripe`.** No `auth.protect()`: the signature
  is its authentication. It verifies `Stripe-Signature` against the raw body
  (`request.text()`) with `STRIPE_WEBHOOK_SECRET` (replays older than 5
  minutes are rejected). Its 6 events, as subscribed in the Dashboard:
  `checkout.session.completed`, `customer.subscription.created`,
  `customer.subscription.updated`, `customer.subscription.deleted`,
  `invoice.paid` and `invoice.payment_failed`.
  - Each one runs the same `syncStripeCustomer` (`lib/billing/sync.ts`, the
    only writer of `workspace_billing`). It locks the billing row, lists the
    customer's subscriptions from Stripe, and overwrites the row with the
    newest live one (else the newest ended one). Duplicate, retried and
    out-of-order events end in the same state, and concurrent syncs can't
    write an older state over a newer one.
  - It returns 500 if the sync fails, so Stripe retries (for up to 3 days).
  - An unknown customer is acknowledged and ignored.
  - Event payloads are never trusted for the plan, so the endpoint's API
    version (the account default, `2024-11-20.acacia`) doesn't matter. The
    SDK (`stripe` 23) uses its pinned `2026-11-18.endive`.
- **Enforcement** (server side; the UI only explains):
  - `createSite` counts the workspace's websites inside a transaction that
    locks the workspace row, so concurrent requests can't both take the last
    slot;
  - `inviteMember` (and resending an expired invitation) checks the plan's
    people limit;
  - the report pages ignore a `?range=` longer than the plan's history;
  - websites over the limit after a downgrade or lapse (the newest ones; the
    oldest up to the limit keep working) stop collecting. `getSiteForCollect`
    computes this in SQL, the GET answer turns both switches off, and POST
    answers `204` with `x-trackzen-ignored: plan-limit`. Their data is kept
    and they resume after an upgrade or when other websites are deleted.
    Billing syncs and website deletions expire the `tracking:` tags of the
    workspace's websites, so this applies on the next page view.
- **Lifecycle.** Renewals are automatic (`invoice.paid`). A cancellation keeps
  the plan until the period ends (`cancel_at`), then
  `customer.subscription.deleted` drops the workspace to Free. A failed payment
  turns the status to `past_due` (a warning on the billing page) while Smart
  Retries run.
- **Deleting a workspace** cancels its Stripe subscriptions first:
  `deleteWorkspace` (the action refuses to delete if cancelling fails) and the
  Clerk webhook on `user.deleted` / `organization.deleted` (it answers 500 so
  Clerk retries).
- **UI.**
  - **Plan & billing** page (`/dashboard/billing`, linked in the sidebar for
    every role): current plan, renewal or end date, usage (websites, people,
    history), payment-failed, ending and over-limit warnings, and the four
    plan cards. Only the owner sees the buttons.
  - Upgrade prompts appear on Add website (at the limit), in the site form's
    error, on the Members page and in the date range picker (locked ranges).
  - Plan-paused websites show "Paused: over plan limit" on their overview and
    "paused" in the website switcher.

**Environment variables.**

- `STRIPE_API_KEY`: the secret key (`sk_test_…` / `sk_live_…`), server only.
- `STRIPE_WEBHOOK_SECRET`: `whsec_…`, from the Dashboard endpoint. For local
  testing, `stripe listen` prints its own.
- `STRIPE_PUBLIC_KEY` (publishable key) is set but unused: hosted Checkout
  needs none.

Use test keys everywhere, Vercel production included, until launch.

**Testing.**

- Forward webhooks to localhost with the Stripe CLI:
  `stripe listen --forward-to localhost:3000/api/webhooks/stripe`. Use the
  secret it prints in place of the Dashboard one while testing locally.
- Test cards: `4242 4242 4242 4242` always succeeds; `4000 0000 0000 0341`
  saves but fails when charged (to test `past_due`). Test clocks simulate
  renewals.
- `.env.local` is the production database, so test billing on a Neon branch
  (`.env.development.local`).

**Stripe Dashboard checklist** (test mode first):

1. Done: three products with monthly prices and lookup keys (verified through
   the API on 2026-12-17: $3.99 / $5.99 / $10.00 USD, monthly).
2. Done: webhook endpoint
   `https://track-zen-three.vercel.app/api/webhooks/stripe` with the 6
   events, enabled.
3. **To do:** public business name, support email and statement descriptor
   (Settings → Business). Still empty on 2026-12-18; test-mode Checkout works
   without them, but customers see them on Checkout, receipts and card
   statements, and live mode needs them.
4. Partly done: the Customer Portal is saved (cards, invoices, cancel at
   period end). **To do:** turn on plan switching between the three products,
   with prorations invoiced immediately and downgrades at the end of the
   period (the billing page promises both). Without it, choosing another plan
   while subscribed only opens the portal's home page.
5. **To do:** Billing → Subscriptions and emails: Smart Retries on, **cancel
   the subscription** after the last retry; receipts, failed-payment and
   expiring-card emails on.
6. Before launch: activate live mode, repeat 1 to 5 there, put the live keys
   and the live webhook secret in Vercel, and decide on Stripe Tax (EU/UK VAT).

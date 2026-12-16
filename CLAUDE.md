# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

Package manager is **Bun** (`packageManager: bun@1.4.5`, `bun.lock`). Don't use npm/yarn/pnpm, which would create a second lockfile.

- `bun install` installs dependencies
- `bun dev` starts the dev server on http://localhost:3000
- `bun run build` makes a production build. It also type-checks and validates `next.config.ts`.
- `bun run lint` runs ESLint (flat config, `eslint-config-next` core-web-vitals + typescript)
- `bunx tsc --noEmit` type-checks on its own

There is no test runner set up yet. Verify UI and tracking changes in a real browser. Run `next dev` too, because it checks prerendering rules (current time, Suspense boundaries) that `next build` doesn't.

Project status, decisions and open tasks are in `README.md` ("Decisions" and "Status and next steps"). Update that section when finishing a piece of work.

## Stack and architecture

TrackZen is an early-stage website-analytics app on Next.js **16.5** App Router (React 19.3, TypeScript strict, Tailwind CSS v4, shadcn/ui on Base UI, Neon Postgres + Drizzle).

Settings that change how code must be written:

- **Cache Components is on** (`cacheComponents: true` + `partialPrefetching: true` in `next.config.ts`). Data fetching is dynamic by default. To cache something, opt in with the `"use cache"` directive plus `cacheLife` / `cacheTag`. Routes are partially prerendered: a static shell, with dynamic parts streamed through `<Suspense>`. Old patterns such as `export const dynamic`, `revalidate` and `runtime` segment configs, or `experimental.ppr`, don't apply. A `runtime` export is not supported at all. Client navigation keeps routes mounted with React `<Activity>`, so component state survives back/forward and effects re-run when a route becomes visible again. See `node_modules/next/dist/docs/app/api-reference/config/next-config-js/cacheComponents.md` and `node_modules/next/dist/docs/app/guides/migrating-to-cache-components.md`.
- **Tailwind v4 runs through a Turbopack loader rule** (`@tailwindcss/turbopack` on `*.css` in `next.config.ts`). There is no `postcss.config` or `tailwind.config`. Theme tokens are defined in CSS with `@theme inline` in `app/globals.css`, where light/dark colors are CSS variables (`--background`, `--foreground`).
- **Fonts are defined once in `lib/fonts.ts`** (`next/font/google`) and applied as CSS variables on `<html>`. `globals.css` maps them to Tailwind tokens: `font-heading` = League Spartan (headings, titles, UI controls), `font-sans` = Manrope (default body text, subheadings), `font-mono` = Geist Mono, `font-flags` = a self-hosted flag-only emoji font (Windows has no flag emoji; render flags with `components/dashboard/country-flag.tsx`). A base-layer rule gives `h1`, `h2`, buttons, labels, nav and menu items/tabs `font-heading`. Don't call `next/font` in components; use these utilities.
- **Typed route helpers** like `LayoutProps<"/">` / `PageProps<...>` are generated globals (in `.next/types`), so they need no import.
- The `@/*` path alias maps to the repo root.
- **Database is Neon Postgres, accessed only through Drizzle ORM (v1 rc).** Neon is declared in `neon.ts`, and the project link lives in `.neon` (gitignored). `neon deploy` applies `neon.ts` and pulls env vars into `.env.local`.
  - `db/connection.ts` is the only place that reads connection strings. It validates them with `@neon/env`'s `parseEnv` and pins `sslmode=verify-full`. It returns `"pooled"` (`DATABASE_URL`, for app queries) or `"unpooled"` (`DATABASE_URL_UNPOOLED`, for migrations and other session-level work).
  - `db/schema.ts` is the schema source of truth. Tenancy: users, organizations and memberships live only in Clerk. `workspaces` has one row per Clerk user (`kind = personal`) or Clerk organization (`kind = organization`), keyed by `clerk_id`; `sites.workspace_id` (cascade delete) is the only link from a site to its tenant, and `events.site_id` (cascade delete) the only link from analytics to a site. `sites.owner_id` (TS `createdBy`) only records who added a site: never authorize with it. Never put workspace or user IDs on events. New event kinds become `event_type` enum values plus nullable `events` columns, not new tables.
  - `lib/db.ts` (`server-only`) exports `getDb()`: a lazily created Drizzle client on a node-postgres `Pool`, cached on `globalThis` and registered with `@vercel/functions`' `attachDatabasePool`. That's Neon's recommended driver for Vercel Fluid / Node.js. Don't add `@neondatabase/serverless`, because the app can't run on the Edge runtime anyway. Query with `getDb()` and the query builder, not raw `pg`.
  - `drizzle.config.ts` loads `.env*` with `@next/env` and uses the unpooled URL.
  - Schema change workflow: edit `db/schema.ts`, run `bun run db:generate --name <change>`, review `drizzle/<timestamp>_<name>/migration.sql`, then run `bun run db:migrate` and `bun run db:check`. Don't use `drizzle-kit push` against shared branches. Never hand-edit `snapshot.json`.
  - `GET /api/health/db` checks connectivity and schema through Drizzle (returns `503` with no details on failure).
  - With Cache Components, call `await connection()` before uncached DB reads in route handlers, or the response may be prerendered at build time.
  - In Server Components, read the current time (`Date.now()`, `new Date()`) only after `await io()` from `next/cache`, or inside `'use cache'`. Partial Prefetching resolves `auth()` and `params` during prefetches, so a clock read after them still fails in `next dev` (`next build` doesn't catch it). See `requestTime()` in `lib/dal/analytics.ts`.
- **Data Access Layer (`lib/dal/`).** Pages read data only through it.
  - `workspaces.ts` resolves the active workspace: `getActiveWorkspace()` (`auth.protect()`, request-deduped) returns a branded `ActiveWorkspace` from the session's `orgId`/`orgRole` (no `orgId` = personal). Roles are owner (TrackZen's `workspaces.owner_user_id`; Clerk's free plan has no custom roles), admin (`org:admin`) and member (`org:member`). Every permission is in `can(workspace, permission)`; Server Actions check it, the UI only hides. Actions that manage people use `getFreshRole()` (Clerk API) instead of the up-to-a-minute-old session claim.
  - `sites.ts` resolves the workspace itself. It returns `OwnedSite`, a branded type meaning "in the active workspace", and returns null for any other site (even one in another workspace of the same user), which pages turn into a 404.
  - `analytics.ts`, `engagement.ts` and `conversions.ts` accept only an `OwnedSite`. Conversion and CTA queries filter with the literal `sql` predicate `type in ('cta_click', 'form_submit')` so they use the partial index `events_site_action_time_idx`. Only `form_submit` is a conversion; `cta_click` is engagement and must never be added to conversion counts or rates. Lookups of a visitor's entries use the literal predicate `type = 'pageview' and channel is not null` (partial index `events_site_visitor_entry_idx`). Its `'use cache'` readers are unexported and keyed on a data version (the latest event time plus the current hour or day), so cached stats are never stale. Live counters stay uncached.
  - Sessions are computed at query time by `sessions.ts` (`sessionCtes`): 30 minutes of inactivity, where a page view's activity ends with its engaged time; a session is credited to its entry, and a direct session keeps the visitor's earlier non-direct entry that day. Duration and bounce rate count only sessions with engagement data. The traffic filter (`?channel=&source=`, parsed by `lib/analytics/filter.ts`) restricts page-view reports through `filteredPageviewIds` (whole sessions), and conversions through their own attribution columns (`attributedTo`). Every report function takes the filter and puts it in its cache key.
  - Cache tags live in `lib/cache-tags.ts`. Site mutations are the Server Actions in `app/dashboard/actions.ts`. Each one re-authenticates, checks `can(workspace, "sites:manage")`, scopes the write with `workspace_id`, and calls `updateTag`. Workspace and member mutations are in `app/dashboard/workspace-actions.ts` and call `refresh()` after changing Clerk data.
  - Inside `'use cache'` use `getClerk()` (`lib/clerk.ts`, `createClerkClient`), never `clerkClient()`, which reads request headers and throws there.
  - Links in emails use `appUrl()` (`lib/app-url.ts`): `APP_URL`, else Vercel's production domain, else the deployment URL, else localhost in development. Never build them from the Host header.
  - Invitation emails go through Resend (`lib/email/send.ts`, plain `fetch`, `RESEND_API_KEY` and `EMAIL_FROM`), never Clerk's email: create Clerk invitations with `notify: false`. Switching workspace (`setActive`) is followed by a full page load (`use-switch-workspace.ts`), because the client router keeps the previous workspace's pages.
- **Tracking pipeline.**
  - `tracker/t.js` is the snippet's source. `bun run build` (via `build:tracker`) minifies it with Bun's bundler into `public/t.js`, which is generated: never edit it by hand, and run `bun run build:tracker` after changing the source. Its cache headers are set in `next.config.ts` (1 hour plus a day of stale-while-revalidate, so script changes reach sites within about a day). Keep it dependency-free, ES5-style and small (currently about 7.8 KB gzipped).
  - `t.js` counting rules, verified in real browsers on plain HTML, Next.js 16 and SvelteKit:
    - one page view per path: `pushState`, `replaceState`, `popstate` and Back/Forward-cache restores (`pageshow`) count, while query-only and hash changes don't;
    - prerendered pages count only on activation (`document.prerendering`);
    - a per-site guard on `window.__trackzen` stops double counting when the snippet is installed twice;
    - the tracking ID comes from `data-site` or `?id=` in the script URL;
    - if `document.currentScript` is null, the script finds its own tag.
  - `t.js` conversion rules, verified in real browsers on plain HTML, Next.js 16 and SvelteKit:
    - before sending anything it fetches `GET /api/collect?id=` (`{p, c}`: the site's page view and conversion switches, browser-cached 5 minutes) and queues events until then; kinds that are off are never sent;
    - CTA clicks are detected by phrase (text, `aria-label`, `title`), link scheme (`tel:`, `mailto:`, WhatsApp) and booking hosts, in a capture-phase listener on `window`, so late-rendered elements count; navigation-style links and "learn more"-type buttons are excluded; one count per CTA per page view;
    - forms count only on success: a native submit that isn't `defaultPrevented`, or within 20 s a success message, reset, removal/hiding, a navigation, or a known form plugin's success event; error text or invalid fields cancel it; search, password, comment and cart forms are ignored; field values are never read;
    - owners can override with `data-tz-cta`, `data-tz-ignore`, `data-tz-form` and `data-tz-section`.
  - `t.js` engagement rules, verified in Edge on plain HTML pages and a pushState SPA:
    - each page view gets a random page key (`i`); `engagement` events (`e: "g"`) carry it with cumulative engaged ms (`m`) and the deepest scroll milestone (`d`: 0/25/50/75/100), and reports query by the max per `page_key`, so repeats and losses never double-count;
    - engaged time counts only while the tab is visible, pauses after 5 minutes without input and is capped at 1 hour;
    - a page that fits on screen counts as 100%; a full-height inner scroller is measured instead of the document;
    - reports go out on hide, on `pagehide` and before an SPA navigation's new page view, and follow the page view switch.
  - It posts to the public `POST /api/collect`. That endpoint is excluded from the Clerk matcher in `proxy.ts`, uses CORS `*`, resolves the site from the tracking ID through a cached lookup, and checks the page hostname against the site's domain. It also enforces the site's `track_pageviews` / `track_conversions` switches, sanitizes element fields with `lib/analytics/conversions.ts`, and drops a repeat conversion from the same visitor within 30 s.
  - Traffic attribution is computed at ingestion and stored on the event (`channel`, `source`, `click_id`, `referrer_host`, `utm_*`). The rules are in `lib/analytics/attribution.ts` (no server imports, so `scripts/` can use it): UTM > ad click IDs > referrer host > `fbclid`/`igshid` > direct. Only a click ID's parameter name is stored, never its value. `t.js` marks a page load's first page view with `n: 1` plus the referrer `r` and the landing campaign parameters `q` (read from the Navigation Timing URL, so sites that strip them still count); only those can be entries. Conversions are credited to their page load's own source, else the visitor's latest non-direct entry that day, else direct (no referrer), else null, shown as "Unknown". Never guess a source: unknown stays null. Labels come from `sourceLabel()`/`channelLabel()`. Existing rows were filled by `bun run db:backfill-attribution`, which is idempotent.
  - Ad blockers (e.g. Brave Shields) block `t.js` requests. When a site reports no data, have the user check the Network tab for `collect` (blocked = ad blocker; `204` = reason in `x-trackzen-ignored`) before changing code. The domain check also rejects Vercel deployment URLs that aren't the registered domain.
  - Visitors are hashed with a daily salt (`lib/analytics/visitor.ts`). No cookies are set and no IPs are stored.
  - Geo data comes from Vercel headers and is empty locally.
  - `POST /api/webhooks/clerk` deletes a user's personal workspace (and its sites) on `user.deleted` and clears them as owner of organizations, and deletes an organization's workspace on `organization.deleted`. It needs `CLERK_WEBHOOK_SIGNING_SECRET` and the endpoint subscribed in the Clerk Dashboard.
- **Design system.** Colors are the purple/indigo tokens in `globals.css`, contrast-checked for both modes. It also adds the `bg-aurora` and `bg-dot-grid` utilities, `shadow-card`, `success`, and chart slots 1–4 (a colorblind-validated order). Use the tokens and don't add raw colors. Route groups: `(marketing)` and `(auth)` use `SiteHeader`, and `/dashboard` has its own sidebar shell.
- **Auth is Clerk (`@clerk/nextjs` 7, Core 3).**
  - `proxy.ts` (Next 16's name for middleware) runs `clerkMiddleware()`, which only provides the session. It is given just `signInUrl`/`signUpUrl`, and its matcher skips `/api/collect`. Don't add `createRouteMatcher` (deprecated) or access rules there.
  - Every protected page, Route Handler and Server Function calls `await auth.protect()` itself. A protected page also needs a `loading.tsx` beside it, because under Cache Components request reads must be inside a Suspense boundary (see `app/dashboard`).
  - `<ClerkProvider>` sits inside `<body>` without `dynamic`, so the layout stays static. Server-rendered `<Show>`, `auth()` and `currentUser()` must be inside `<Suspense>` (see `components/site-header.tsx`, the shared header rendered by the layout).
  - Never call `auth()` inside `'use cache'`. Pass the `userId` in instead.
  - Render the user menu with `components/user-menu.tsx`, not a bare `<UserButton />`. It mounts the button after hydration, because clerk-js can finish loading before React hydrates the header, which caused hydration mismatches.
  - Env vars: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`.
  - Sign-in and sign-up are the app's own pages: `app/(auth)/sign-in/[[...sign-in]]` and `app/(auth)/sign-up/[[...sign-up]]`, with `<SignIn />`/`<SignUp />` in `<Suspense>`.
  - The URLs and the post-auth fallback (`/dashboard`) are defined once in `lib/auth-routes.ts`. They're passed to both `clerkMiddleware({ signInUrl, signUpUrl })`, which handles server-side `auth.protect()` redirects, and the `<ClerkProvider>` props, which handle client components and fallback redirects. Change them there, not via `NEXT_PUBLIC_CLERK_*` env vars.
  - Clerk's `appearance.variables` point at the shadcn CSS variables, so Clerk UI follows light/dark mode. Fonts use the `next/font` variables, because Tailwind's `--font-*` theme vars are inlined, not emitted.
  - For Clerk work, load the `clerk-nextjs-patterns` skill.
- **Drizzle agent tooling:** load the `drizzle` skill (`.agents/skills/drizzle`, symlinked into `.claude/skills`) for Drizzle work, and prefer the `drizzle` MCP server in `.mcp.json` (`bun run drizzle-kit mcp`) when it's connected. Run drizzle-kit through Bun, never `bunx`/`npx -y`. After upgrading drizzle-kit, refresh the skill with `bun run drizzle-kit skills`.

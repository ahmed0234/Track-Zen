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

There is no test runner set up yet.

## Stack and architecture

TrackZen is an early-stage website-analytics app on Next.js **16.5** App Router (React 19.3, TypeScript strict, Tailwind CSS v4, shadcn/ui on Base UI, Neon Postgres + Drizzle).

Settings that change how code must be written:

- **Cache Components is on** (`cacheComponents: true` + `partialPrefetching: true` in `next.config.ts`). Data fetching is dynamic by default. To cache something, opt in with the `"use cache"` directive plus `cacheLife` / `cacheTag`. Routes are partially prerendered: a static shell, with dynamic parts streamed through `<Suspense>`. Old patterns such as `export const dynamic`, `revalidate` and `runtime` segment configs, or `experimental.ppr`, don't apply. A `runtime` export is not supported at all. Client navigation keeps routes mounted with React `<Activity>`, so component state survives back/forward and effects re-run when a route becomes visible again. See `node_modules/next/dist/docs/app/api-reference/config/next-config-js/cacheComponents.md` and `node_modules/next/dist/docs/app/guides/migrating-to-cache-components.md`.
- **Tailwind v4 runs through a Turbopack loader rule** (`@tailwindcss/turbopack` on `*.css` in `next.config.ts`). There is no `postcss.config` or `tailwind.config`. Theme tokens are defined in CSS with `@theme inline` in `app/globals.css`, where light/dark colors are CSS variables (`--background`, `--foreground`).
- **Fonts are defined once in `lib/fonts.ts`** (`next/font/google`) and applied as CSS variables on `<html>`. `globals.css` maps them to Tailwind tokens: `font-heading` = League Spartan (headings, titles, UI controls), `font-sans` = Manrope (default body text, subheadings), `font-mono` = Geist Mono. A base-layer rule gives `h1`, `h2`, buttons, labels, nav and menu items/tabs `font-heading`. Don't call `next/font` in components; use these utilities.
- **Typed route helpers** like `LayoutProps<"/">` / `PageProps<...>` are generated globals (in `.next/types`), so they need no import.
- The `@/*` path alias maps to the repo root.
- **Database is Neon Postgres, accessed only through Drizzle ORM (v1 rc).** Neon is declared in `neon.ts`, and the project link lives in `.neon` (gitignored). `neon deploy` applies `neon.ts` and pulls env vars into `.env.local`.
  - `db/connection.ts` is the only place that reads connection strings. It validates them with `@neon/env`'s `parseEnv` and pins `sslmode=verify-full`. It returns `"pooled"` (`DATABASE_URL`, for app queries) or `"unpooled"` (`DATABASE_URL_UNPOOLED`, for migrations and other session-level work).
  - `db/schema.ts` is the schema source of truth.
  - `lib/db.ts` (`server-only`) exports `getDb()`: a lazily created Drizzle client on a node-postgres `Pool`, cached on `globalThis` and registered with `@vercel/functions`' `attachDatabasePool`. That's Neon's recommended driver for Vercel Fluid / Node.js. Don't add `@neondatabase/serverless`, because the app can't run on the Edge runtime anyway. Query with `getDb()` and the query builder, not raw `pg`.
  - `drizzle.config.ts` loads `.env*` with `@next/env` and uses the unpooled URL.
  - Schema change workflow: edit `db/schema.ts`, run `bun run db:generate --name <change>`, review `drizzle/<timestamp>_<name>/migration.sql`, then run `bun run db:migrate` and `bun run db:check`. Don't use `drizzle-kit push` against shared branches. Never hand-edit `snapshot.json`.
  - `GET /api/health/db` checks connectivity and schema through Drizzle (returns `503` with no details on failure).
  - With Cache Components, call `await connection()` before uncached DB reads in route handlers, or the response may be prerendered at build time.
- **Auth is Clerk (`@clerk/nextjs` 7, Core 3).**
  - `proxy.ts` (Next 16's name for middleware) runs a bare `clerkMiddleware()` that only provides the session. Don't add `createRouteMatcher` (deprecated) or access rules there.
  - Every protected page, Route Handler and Server Function calls `await auth.protect()` itself. A protected page also needs a `loading.tsx` beside it, because under Cache Components request reads must be inside a Suspense boundary (see `app/dashboard`).
  - `<ClerkProvider>` sits inside `<body>` without `dynamic`, so the layout stays static. Server-rendered `<Show>`, `auth()` and `currentUser()` must be inside `<Suspense>` (see `components/site-header.tsx`, the shared header rendered by the layout).
  - Never call `auth()` inside `'use cache'`. Pass the `userId` in instead.
  - Env vars: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`.
  - Sign-in and sign-up are the app's own pages: `app/(auth)/sign-in/[[...sign-in]]` and `app/(auth)/sign-up/[[...sign-up]]`, with `<SignIn />`/`<SignUp />` in `<Suspense>`.
  - The URLs and the post-auth fallback (`/dashboard`) are defined once in `lib/auth-routes.ts`. They're passed to both `clerkMiddleware({ signInUrl, signUpUrl })`, which handles server-side `auth.protect()` redirects, and the `<ClerkProvider>` props, which handle client components and fallback redirects. Change them there, not via `NEXT_PUBLIC_CLERK_*` env vars.
  - Clerk's `appearance.variables` point at the shadcn CSS variables, so Clerk UI follows light/dark mode. Fonts use the `next/font` variables, because Tailwind's `--font-*` theme vars are inlined, not emitted.
  - For Clerk work, load the `clerk-nextjs-patterns` skill.
- **Drizzle agent tooling:** load the `drizzle` skill (`.agents/skills/drizzle`, symlinked into `.claude/skills`) for Drizzle work, and prefer the `drizzle` MCP server in `.mcp.json` (`bun run drizzle-kit mcp`) when it's connected. Run drizzle-kit through Bun, never `bunx`/`npx -y`. After upgrading drizzle-kit, refresh the skill with `bun run drizzle-kit skills`.

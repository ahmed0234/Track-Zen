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

TrackZen is an early-stage Next.js **16.5** App Router app (React 19.3, TypeScript strict, Tailwind CSS v4). Only the scaffold exists so far: `app/layout.tsx`, a stub `app/page.tsx` and `app/globals.css`. The metadata in `layout.tsx` still has the create-next-app defaults.

Settings that change how code must be written:

- **Cache Components is on** (`cacheComponents: true` + `partialPrefetching: true` in `next.config.ts`). Data fetching is dynamic by default. To cache something, opt in with the `"use cache"` directive plus `cacheLife` / `cacheTag`. Routes are partially prerendered: a static shell, with dynamic parts streamed through `<Suspense>`. Old patterns such as `export const dynamic`, `revalidate` and `runtime` segment configs, or `experimental.ppr`, don't apply. A `runtime` export is not supported at all. Client navigation keeps routes mounted with React `<Activity>`, so component state survives back/forward and effects re-run when a route becomes visible again. See `node_modules/next/dist/docs/app/api-reference/config/next-config-js/cacheComponents.md` and `node_modules/next/dist/docs/app/guides/migrating-to-cache-components.md`.
- **Tailwind v4 runs through a Turbopack loader rule** (`@tailwindcss/turbopack` on `*.css` in `next.config.ts`). There is no `postcss.config` or `tailwind.config`. Theme tokens are defined in CSS with `@theme inline` in `app/globals.css`, where light/dark colors are CSS variables (`--background`, `--foreground`).
- **Fonts are defined once in `lib/fonts.ts`** (`next/font/google`) and applied as CSS variables on `<html>`. `globals.css` maps them to Tailwind tokens: `font-heading` = League Spartan (headings, titles, UI controls), `font-sans` = Manrope (default body text, subheadings), `font-mono` = Geist Mono. A base-layer rule gives `h1`, `h2`, buttons, labels, nav and menu items/tabs `font-heading`. Don't call `next/font` in components; use these utilities.
- **Typed route helpers** like `LayoutProps<"/">` / `PageProps<...>` are generated globals (in `.next/types`), so they need no import.
- The `@/*` path alias maps to the repo root.

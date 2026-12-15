// Auth routes, the single source of truth. Used by proxy.ts (so server-side
// auth.protect() redirects here) and by <ClerkProvider> in the root layout
// (so Clerk's client components and post-auth redirects use them). Keep these
// in sync with the pages in app/(auth).
export const authRoutes = {
  signIn: "/sign-in",
  signUp: "/sign-up",
  // Where users land after signing in or up, when no `redirect_url` says
  // otherwise. Protected pages add one, so users return to the page they
  // asked for.
  afterAuth: "/dashboard",
} as const;

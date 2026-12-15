import { clerkMiddleware } from "@clerk/nextjs/server";

import { authRoutes } from "@/lib/auth-routes";

// Makes the Clerk session available to auth() in pages, Route Handlers and
// Server Functions. It deliberately decides nothing about access: each
// protected resource calls `await auth.protect()` itself (Clerk's recommended
// pattern; `createRouteMatcher` is deprecated in @clerk/nextjs 7).
// signInUrl / signUpUrl send auth.protect() redirects to the app's own pages
// instead of Clerk's hosted Account Portal.
export default clerkMiddleware({
  signInUrl: authRoutes.signIn,
  signUpUrl: authRoutes.signUp,
});

export const config = {
  matcher: [
    // Skip Next.js internals and static files, unless found in search params.
    // Also skip the public collect endpoint: it's called from customers'
    // websites, never carries a Clerk session, and must stay fast.
    "/((?!_next|api/collect|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes (except the collect endpoint)
    "/(api(?!/collect)|trpc)(.*)",
  ],
};

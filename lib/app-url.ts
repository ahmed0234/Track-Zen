import "server-only";

// The app's public URL, for links that leave the app (invitation emails and
// the URL Clerk sends invitees back to). Never derived from the request's
// Host header, which a client can forge.
// 1. APP_URL, when set (e.g. https://track-zen-three.vercel.app).
// 2. On Vercel: the production domain for production deployments, the
//    deployment's own URL for previews.
// 3. In development: http://localhost:<PORT>.
export function appUrl(): string {
  const explicit = process.env.APP_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");

  const vercelEnv = process.env.VERCEL_ENV;
  const production = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercelEnv === "production" && production) return `https://${production}`;
  if (vercelEnv && process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;

  if (process.env.NODE_ENV === "development") {
    return `http://localhost:${process.env.PORT ?? 3000}`;
  }
  throw new Error("Set APP_URL to the app's public URL, e.g. https://example.com");
}

// Where Stripe Checkout and the billing portal send the user back to. Unlike
// email links, the user is in this app right now, so in development that is
// localhost even though APP_URL (set for invitation emails) is production.
export function returnUrl(path: string): string {
  const base =
    process.env.NODE_ENV === "development"
      ? `http://localhost:${process.env.PORT ?? 3000}`
      : appUrl();
  return `${base}${path}`;
}

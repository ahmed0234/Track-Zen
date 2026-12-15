import "server-only";

import { headers } from "next/headers";

// The origin the tracking script is served from: this deployment's own
// public URL, taken from the request so previews and custom domains are
// right without configuration. Reads request headers, so call it inside
// <Suspense>.
export async function getAppOrigin(): Promise<string> {
  const requestHeaders = await headers();
  const host =
    requestHeaders.get("x-forwarded-host")?.split(",")[0].trim() ??
    requestHeaders.get("host") ??
    "localhost:3000";
  const protocol =
    requestHeaders.get("x-forwarded-proto")?.split(",")[0].trim() ??
    (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
  return `${protocol}://${host}`;
}

export function trackingSnippet(origin: string, trackingId: string): string {
  return `<script defer src="${origin}/t.js" data-site="${trackingId}"></script>`;
}

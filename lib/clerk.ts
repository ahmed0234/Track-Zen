import "server-only";

import { createClerkClient } from "@clerk/nextjs/server";

// Clerk Backend API client built from the secret key alone. Unlike
// `clerkClient()`, it reads nothing from the request, so it also works inside
// 'use cache' functions. Created on first use, cached for the process.
let client: ReturnType<typeof createClerkClient> | undefined;

export function getClerk(): ReturnType<typeof createClerkClient> {
  client ??= createClerkClient({
    secretKey: process.env.CLERK_SECRET_KEY,
    publishableKey: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
  });
  return client;
}

import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";

export const metadata: Metadata = {
  title: "Dashboard",
};

// Protected page. Every protected page, Route Handler and Server Function
// calls `auth.protect()` itself. proxy.ts only provides the session.
// Signed-out visitors are redirected to sign-in, and come back here after.
export default async function DashboardPage() {
  await auth.protect();

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10">
      <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
      <p className="mt-2 text-muted-foreground">
        Your sites and traffic will appear here.
      </p>
    </main>
  );
}

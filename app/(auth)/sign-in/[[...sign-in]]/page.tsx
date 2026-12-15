import type { Metadata } from "next";
import { Suspense } from "react";
import { SignIn } from "@clerk/nextjs";

export const metadata: Metadata = {
  title: "Sign in",
};

// Optional catch-all route: <SignIn /> also renders its own sub-steps here
// (e.g. /sign-in/factor-one, /sign-in/sso-callback). It reads the URL, so
// under Cache Components it must sit inside <Suspense>.
export default function SignInPage() {
  return (
    <Suspense>
      <SignIn />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { SignUp } from "@clerk/nextjs";

export const metadata: Metadata = {
  title: "Sign up",
};

// Optional catch-all route: <SignUp /> also renders its own sub-steps here
// (e.g. /sign-up/verify-email-address). It reads the URL, so under Cache
// Components it must sit inside <Suspense>.
export default function SignUpPage() {
  return (
    <Suspense>
      <SignUp />
    </Suspense>
  );
}

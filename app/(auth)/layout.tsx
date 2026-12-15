import { SiteHeader } from "@/components/site-header";

// Shared layout for the auth pages (sign-in, sign-up). The (auth) route group
// adds no URL segment, so the pages live at /sign-in and /sign-up.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <main className="relative isolate flex flex-1 items-center justify-center px-4 py-12">
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-dot-grid opacity-60"
        />
        {children}
      </main>
    </>
  );
}

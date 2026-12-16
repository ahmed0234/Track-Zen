import { Brand } from "@/components/brand";
import { HeaderAuthActions } from "@/components/header-auth-actions";
import { ModeToggle } from "@/components/mode-toggle";

// Header for the auth pages. The landing page has its own
// (components/landing/landing-header.tsx) and the dashboard its app shell.
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/70 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Brand />
        <div className="flex items-center gap-2">
          <HeaderAuthActions />
          <ModeToggle />
        </div>
      </div>
    </header>
  );
}

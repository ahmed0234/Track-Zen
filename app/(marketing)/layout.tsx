import { LandingDocument } from "@/components/landing/landing-document";
import { LandingHeader } from "@/components/landing/landing-header";

// The landing page is always dark: `dark` on this wrapper applies the dark
// tokens from the first paint, and LandingDocument extends them to the whole
// document while the page is shown.
export default function MarketingLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="landing dark flex flex-1 flex-col bg-night text-foreground">
      <LandingDocument />
      <LandingHeader />
      <main className="flex flex-1 flex-col">{children}</main>
    </div>
  );
}

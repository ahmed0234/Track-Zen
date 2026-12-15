import type { Metadata } from "next";
import "./globals.css";
import { ClerkProvider } from "@clerk/nextjs";
import { SiteHeader } from "@/components/site-header";
import { ThemeProvider } from "@/components/theme-provider";
import { authRoutes } from "@/lib/auth-routes";
import { fontVariables } from "@/lib/fonts";

export const metadata: Metadata = {
  title: {
    default: "Track-Zen | Website Analytics & Visitor Tracking Platform",
    template: "%s | Track-Zen",
  },
  description:
    "Understand your website traffic with Track-Zen. Track visitors, analyze traffic sources, monitor performance, and gain actionable insights with powerful website analytics.",
  applicationName: "Track-Zen",
  keywords: [
    "Website Analytics",
    "Website Visitor Tracking",
    "Traffic Analytics",
    "Website Performance",
    "Visitor Insights",
    "Traffic Sources",
    "Web Analytics Platform",
  ],
  openGraph: {
    title: "Track-Zen | Website Analytics & Visitor Tracking Platform",
    description:
      "Understand your website traffic with Track-Zen. Track visitors, analyze traffic sources, monitor performance, and gain actionable insights with powerful website analytics.",
    siteName: "Track-Zen",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Track-Zen | Website Analytics & Visitor Tracking Platform",
    description:
      "Understand your website traffic with Track-Zen. Track visitors, analyze traffic sources, monitor performance, and gain actionable insights with powerful website analytics.",
  },
  icons: {
    icon: [
      {
        url: "/Crimson%20Orbital%20Analytics%20Emblem%20Logo.png",
        type: "image/png",
        sizes: "1254x1254",
      },
    ],
    apple: [
      {
        url: "/Crimson%20Orbital%20Analytics%20Emblem%20Logo.png",
        type: "image/png",
        sizes: "1254x1254",
      },
    ],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${fontVariables} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* Inside <body>, without the `dynamic` prop, so the layout stays
            in the prerendered static shell (Cache Components). */}
        <ClerkProvider
          signInUrl={authRoutes.signIn}
          signUpUrl={authRoutes.signUp}
          signInFallbackRedirectUrl={authRoutes.afterAuth}
          signUpFallbackRedirectUrl={authRoutes.afterAuth}
          appearance={{
            // Clerk components use the app's theme tokens, so they follow
            // light/dark mode and match the shadcn UI.
            variables: {
              colorPrimary: "var(--primary)",
              colorPrimaryForeground: "var(--primary-foreground)",
              colorBackground: "var(--card)",
              colorForeground: "var(--card-foreground)",
              colorMuted: "var(--muted)",
              colorMutedForeground: "var(--muted-foreground)",
              colorInput: "var(--background)",
              colorInputForeground: "var(--foreground)",
              colorBorder: "var(--border)",
              colorRing: "var(--ring)",
              colorDanger: "var(--destructive)",
              colorNeutral: "var(--foreground)",
              borderRadius: "var(--radius)",
              // next/font variables from lib/fonts.ts. (Tailwind's
              // --font-sans/--font-heading are inlined, not runtime vars.)
              fontFamily: "var(--font-manrope)",
              fontFamilyButtons: "var(--font-league-spartan)",
            },
          }}
        >
          <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
          >
            <SiteHeader />
            {children}
          </ThemeProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}

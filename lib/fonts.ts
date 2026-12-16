import { Geist_Mono, League_Spartan, Manrope } from "next/font/google";
import localFont from "next/font/local";

// Primary: headings and main UI text (buttons, labels, menus, tabs).
export const leagueSpartan = League_Spartan({
  subsets: ["latin"],
  variable: "--font-league-spartan",
});

// Secondary: subheadings and paragraphs (the default body font).
export const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
});

// Monospace: code blocks and other `font-mono` text.
export const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

// Country flag emoji, drawn the same on every platform. Windows has no flag
// emoji: it shows two letters ("PK") instead. A Twemoji subset with only the
// flags (78 KB, license next to the file). The unicode-range limits it to the
// regional indicator letters flags are made of, and it isn't preloaded, so
// browsers download it only when a flag is on screen. Used by `font-flags`.
export const countryFlags = localFont({
  src: "../assets/fonts/twemoji-country-flags.woff2",
  variable: "--font-country-flags",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "unicode-range", value: "U+1F1E6-1F1FF" }],
});

// Apply once on <html>. globals.css maps these variables to the Tailwind
// font-heading, font-sans and font-mono utilities.
export const fontVariables = [
  leagueSpartan.variable,
  manrope.variable,
  geistMono.variable,
  countryFlags.variable,
].join(" ");

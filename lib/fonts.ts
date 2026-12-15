import { Geist_Mono, League_Spartan, Manrope } from "next/font/google";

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

// Apply once on <html>. globals.css maps these variables to the Tailwind
// font-heading, font-sans and font-mono utilities.
export const fontVariables = [
  leagueSpartan.variable,
  manrope.variable,
  geistMono.variable,
].join(" ");

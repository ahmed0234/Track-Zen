"use client";

import { useLayoutEffect } from "react";

// The landing page is always dark. Its wrapper carries the `dark` class from
// the first paint; this also darkens the document itself (portals such as
// the account menu, scrollbars, overscroll) and turns on smooth scrolling for
// the in-page links, while the page is visible. When the user navigates away
// Next.js hides the page with <Activity>, which runs the cleanup, so the rest
// of the app keeps the user's own theme.
export function LandingDocument() {
  useLayoutEffect(() => {
    const html = document.documentElement;
    const wasDark = html.classList.contains("dark");
    const colorScheme = html.style.colorScheme;

    html.classList.add("landing-page");
    if (!wasDark) html.classList.add("dark");
    html.style.colorScheme = "dark";

    return () => {
      html.classList.remove("landing-page");
      if (!wasDark) html.classList.remove("dark");
      html.style.colorScheme = colorScheme;
    };
  }, []);

  return null;
}

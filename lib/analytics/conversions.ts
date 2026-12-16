import type { conversionKind, elementPlacement } from "@/db/schema";

// Vocabulary for conversion events (CTA clicks and form submissions), shared
// by the collect endpoint (validation) and the dashboard (labels). The values
// are defined once, as Postgres enums in db/schema.ts.

export type ConversionKind = (typeof conversionKind.enumValues)[number];
export type ElementPlacement = (typeof elementPlacement.enumValues)[number];
export type ConversionType = "cta_click" | "form_submit";

export const KIND_LABELS: Record<ConversionKind, string> = {
  call: "Call",
  booking: "Booking",
  consultation: "Consultation",
  quote: "Quote",
  hire: "Hire",
  contact: "Contact",
  callback: "Callback",
  other: "Other",
};

export const PLACEMENT_LABELS: Record<ElementPlacement, string> = {
  header: "Header",
  navigation: "Navigation",
  main: "Main content",
  sidebar: "Sidebar",
  footer: "Footer",
  popup: "Popup",
  floating: "Floating button",
};

export const TYPE_LABELS: Record<ConversionType, string> = {
  cta_click: "CTA click",
  form_submit: "Form submission",
};

// Order used wherever placements are listed: top of the page to bottom.
export const PLACEMENT_ORDER: ElementPlacement[] = [
  "header",
  "navigation",
  "main",
  "sidebar",
  "footer",
  "popup",
  "floating",
];

// ---------------------------------------------------------------------------
// Sanitizers for values sent by the tracking script. The tracking ID is
// public, so anything here may also come from a hand-written request: every
// value is bounded, normalized, and dropped when it doesn't fit its shape.

// Collapses whitespace, removes control characters and bounds the length.
export function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\ufeff]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
  return text || null;
}

export function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
): T | null {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : null;
}

// A link destination or form action, reduced to what identifies it:
// "tel:+15551234567", "mailto:hello@example.com", or a web URL without its
// query string and hash (those can carry visitor data, such as an email
// address prefilled into a booking link).
export function cleanTarget(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  switch (url.protocol) {
    case "tel:":
    case "sms:": {
      const number = decodeURIComponent(url.pathname).replace(/[^\d+]/g, "").slice(0, 20);
      return number ? `${url.protocol}${number}` : url.protocol;
    }
    case "mailto:": {
      const address = decodeURIComponent(url.pathname).trim().toLowerCase();
      return /^[^\s@]{1,64}@[^\s@]{1,190}$/.test(address)
        ? `mailto:${address}`
        : "mailto:";
    }
    case "whatsapp:":
      return "whatsapp:";
    case "http:":
    case "https:":
      return `${url.origin}${url.pathname}`.slice(0, 512);
    default:
      return null;
  }
}

// "a", "button#book", "form#contact-form".
export function cleanSelector(value: unknown): string | null {
  return typeof value === "string" &&
    /^[a-z][a-z0-9-]{0,30}(#[A-Za-z_][\w-]{0,80})?$/.test(value)
    ? value
    : null;
}

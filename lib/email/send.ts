import "server-only";

// Sends one email through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email).
// Plain fetch, so no SDK dependency. Needs RESEND_API_KEY and EMAIL_FROM
// ("Name <address@verified-domain>").

export type Email = {
  to: string;
  subject: string;
  html: string;
  text: string;
  // Resend sends one email per key within 24 hours, so a retried request
  // never delivers twice. Use "<kind>/<entity id>".
  idempotencyKey: string;
};

export async function sendEmail(email: Email): Promise<{ ok: boolean }> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    console.error("sendEmail: RESEND_API_KEY and EMAIL_FROM must be set");
    return { ok: false };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": email.idempotencyKey,
      },
      body: JSON.stringify({
        from,
        to: [email.to],
        subject: email.subject,
        html: email.html,
        text: email.text,
      }),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (!response.ok) {
      // Resend's error body names the problem (never contains the key).
      console.error("sendEmail failed", response.status, await response.text());
      return { ok: false };
    }
    return { ok: true };
  } catch (error) {
    console.error("sendEmail failed", error);
    return { ok: false };
  }
}

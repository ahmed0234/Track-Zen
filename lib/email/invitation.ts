// The workspace invitation email: HTML (table layout and inline styles, which
// email clients need) plus a plain-text version. Names come from users, so
// everything interpolated into the HTML is escaped. Colors are the app's
// light-theme tokens converted to hex (email clients don't support oklch or
// CSS variables): primary #5444e4, foreground #151628, muted #65677d.

export type InvitationEmailInput = {
  workspaceName: string;
  inviterName: string;
  role: "admin" | "member";
  acceptUrl: string;
  expiresAt: Date;
};

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const ROLE_TEXT = {
  admin: "an admin: you'll be able to view its websites and analytics, add and manage websites, and invite people",
  member: "a member: you'll be able to view its websites and analytics",
};

export function invitationEmail(input: InvitationEmailInput) {
  const expires = input.expiresAt.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  const subject = `${input.inviterName} invited you to ${input.workspaceName} on TrackZen`;

  const workspace = escapeHtml(input.workspaceName);
  const inviter = escapeHtml(input.inviterName);
  const url = escapeHtml(input.acceptUrl);

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f8;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">Join the ${workspace} workspace on TrackZen. This invitation expires on ${expires}.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f8;">
<tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
<tr><td style="padding:0 8px 20px;font-family:Helvetica,Arial,sans-serif;font-size:20px;font-weight:700;color:#151628;">Track<span style="color:#5444e4;">Zen</span></td></tr>
<tr><td style="background:#ffffff;border-radius:16px;padding:36px 32px;border:1px solid #e6e6ef;font-family:Helvetica,Arial,sans-serif;color:#151628;">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:700;">Join ${workspace} on TrackZen</h1>
<p style="margin:0 0 16px;font-size:15px;line-height:1.6;"><strong>${inviter}</strong> invited you to the <strong>${workspace}</strong> workspace as ${ROLE_TEXT[input.role]}.</p>
<p style="margin:0 0 28px;font-size:15px;line-height:1.6;">TrackZen is privacy-friendly website analytics: visitors, traffic sources and conversions, without cookies.</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:10px;background:#5444e4;">
<a href="${url}" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">Accept invitation</a>
</td></tr></table>
<p style="margin:28px 0 0;font-size:13px;line-height:1.6;color:#65677d;">This invitation expires on ${expires}. If the button doesn't work, copy this link into your browser:<br><a href="${url}" style="color:#5444e4;word-break:break-all;">${url}</a></p>
</td></tr>
<tr><td style="padding:20px 8px 0;font-family:Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:#65677d;">You received this email because ${inviter} entered your address in TrackZen. If you weren't expecting it, you can ignore it: nothing happens unless you accept.</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = `Join ${input.workspaceName} on TrackZen

${input.inviterName} invited you to the ${input.workspaceName} workspace as ${ROLE_TEXT[input.role]}.

Accept the invitation:
${input.acceptUrl}

This invitation expires on ${expires}.

You received this email because ${input.inviterName} entered your address in TrackZen. If you weren't expecting it, you can ignore it: nothing happens unless you accept.
`;

  return { subject, html, text };
}

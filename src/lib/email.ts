/**
 * Sends email through Resend (https://resend.com/docs/api-reference/emails/send-email).
 * Needs RESEND_API_KEY. Until Oak's domain is verified in Resend (Step 7),
 * EMAIL_FROM stays on Resend's test sender, which only delivers to the
 * address that owns the Resend account.
 */
export async function sendEmail(msg: {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}): Promise<{ sent: true } | { sent: false; reason: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { sent: false, reason: "Email isn't set up yet (no RESEND_API_KEY)." };

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM || "Oak Fitness <onboarding@resend.dev>",
      to: [msg.to],
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
      ...(msg.replyTo ? { reply_to: msg.replyTo } : {}),
    }),
  });
  if (res.ok) return { sent: true };
  const body = await res.text().catch(() => "");
  console.error("Resend error", res.status, body);
  return { sent: false, reason: `The email service said no (${res.status}).` };
}

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { escapeHtml } from "@/lib/email";
import { isDueToday, startOfCheckInWeek } from "@/lib/week";

export type Missing = { id: string; name: string; email: string };

/** Active clients who haven't sent a check-in since Monday (Eastern). */
export async function clientsMissingCheckIn(supabase: SupabaseClient): Promise<{ missing: Missing[]; error?: string }> {
  const weekStart = startOfCheckInWeek().toISOString();
  const [clients, sent] = await Promise.all([
    supabase
      .from("clients")
      .select("id, profile:profiles!clients_id_fkey(full_name, email, role)")
      .eq("status", "active")
      .returns<{ id: string; profile: { full_name: string | null; email: string; role: string } | null }[]>(),
    supabase.from("check_ins").select("client_id").gte("sent_at", weekStart),
  ]);
  const error = clients.error?.message ?? sent.error?.message;
  if (error) return { missing: [], error };
  const done = new Set((sent.data ?? []).map((r) => r.client_id as string));
  return {
    missing: (clients.data ?? [])
      .filter((c) => !done.has(c.id) && c.profile?.email)
      .map((c) => ({ id: c.id, name: c.profile!.full_name ?? c.profile!.email, email: c.profile!.email })),
  };
}

/** Test addresses from the seed data; no point emailing them. */
export const isTestAddress = (email: string) => /@example\.(com|org|net)$/i.test(email);

export function reminderEmail(name: string, link: string, now = new Date()) {
  const first = name.split(" ")[0];
  const today = isDueToday(now);
  const subject = today ? "Your Oak Fitness check-in is due today" : "Your Oak Fitness check-in is due Sunday";
  const lead = today
    ? "Your weekly check-in is due today and we haven't seen it yet."
    : "Quick reminder: your weekly check-in is due Sunday.";
  return {
    subject,
    text: `Hi ${first},\n\n${lead} It takes about five minutes.\n\nSend it here: ${link}\n\nOak Fitness`,
    html: `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:520px;color:#1c1c1c">
<p style="font-size:16px">Hi ${escapeHtml(first)},</p>
<p style="font-size:16px;line-height:1.5">${escapeHtml(lead)} It takes about five minutes.</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#555a2e;color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">Send my check-in</a></p>
<p style="font-size:13px;color:#5f6058">Oak Fitness</p>
</div>`,
  };
}

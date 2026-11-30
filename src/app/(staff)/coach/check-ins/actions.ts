"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { firstName, requireRole } from "@/lib/auth";
import { escapeHtml, sendEmail } from "@/lib/email";
import { createClient } from "@/lib/supabase/server";

export type ReplyState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "done"; emailed: boolean; message: string };

/** Saves the coach's reply, marks the check-in reviewed and emails the client. */
export async function replyToCheckIn(_prev: ReplyState, formData: FormData): Promise<ReplyState> {
  const coach = await requireRole("coach", "admin");
  const id = String(formData.get("check_in_id") ?? "");
  const reply = String(formData.get("reply") ?? "").trim();
  if (!reply) return { status: "error", message: "Write a reply first." };

  const supabase = await createClient();
  // Row-level security only lets this through for the client's coach or an admin.
  const { data: checkIn, error } = await supabase
    .from("check_ins")
    .update({ coach_reply: reply, reviewed_by: coach.id, reviewed_at: new Date().toISOString() })
    .eq("id", id)
    .select("id, week, client_id")
    .maybeSingle();
  if (error || !checkIn) {
    if (error) console.error("replyToCheckIn:", error.message);
    return { status: "error", message: "Couldn't save the reply. You may not be this client's coach." };
  }
  revalidatePath("/coach/check-ins");

  const { data: client } = await supabase
    .from("profiles")
    .select("email, full_name")
    .eq("id", checkIn.client_id)
    .maybeSingle();
  if (!client) return { status: "done", emailed: false, message: "Reply saved. Couldn't find the client's email." };

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const link = `${origin}/history/${checkIn.id}`;
  const coachName = firstName(coach);
  const clientName = firstName(client);

  const result = await sendEmail({
    to: client.email,
    replyTo: coach.email,
    subject: `Coach ${coachName} replied to your week ${checkIn.week} check-in`,
    text: `Hi ${clientName},\n\n${reply}\n\n— Coach ${coachName}\n\nSee your check-in: ${link}`,
    html: `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:520px;color:#1c1c1c">
<p style="font-size:16px">Hi ${escapeHtml(clientName)},</p>
<p style="font-size:16px;line-height:1.5;white-space:pre-line;background:#f4f4ef;border-radius:12px;padding:16px">${escapeHtml(reply)}</p>
<p style="font-size:16px">— Coach ${escapeHtml(coachName)}</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#555a2e;color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">See your week ${checkIn.week} check-in</a></p>
<p style="font-size:13px;color:#5f6058">Oak Fitness</p>
</div>`,
  });

  return result.sent
    ? { status: "done", emailed: true, message: `Reply sent. ${clientName} gets an email now.` }
    : { status: "done", emailed: false, message: `Reply saved, but the email didn't go out. ${result.reason}` };
}

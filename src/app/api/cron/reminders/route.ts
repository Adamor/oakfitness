import { NextResponse, type NextRequest } from "next/server";
import { sendEmail } from "@/lib/email";
import { clientsMissingCheckIn, isTestAddress, reminderEmail } from "@/lib/reminders";
import { adminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Saturday 9am and Sunday 6pm (Eastern) check-in reminders: Vercel Schedules in vercel.json.
 * Vercel calls this with "Authorization: Bearer <CRON_SECRET>"; anyone else
 * gets 401. Emails every active client who hasn't checked in since Monday.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const supabase = adminClient();
  if (!supabase) return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is not set" }, { status: 500 });

  const { missing, error } = await clientsMissingCheckIn(supabase);
  if (error) return NextResponse.json({ error }, { status: 500 });

  const link = new URL("/check-in", request.url).toString();
  let sent = 0;
  const failed: string[] = [];
  for (const c of missing.filter((m) => !isTestAddress(m.email))) {
    const res = await sendEmail({ to: c.email, ...reminderEmail(c.name, link) });
    if (res.sent) sent++;
    else failed.push(c.id);
  }
  console.log(`reminders: ${missing.length} missing, ${sent} sent, ${failed.length} failed`);
  return NextResponse.json({ missing: missing.length, sent, failed: failed.length });
}

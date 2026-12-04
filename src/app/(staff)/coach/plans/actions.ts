"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { firstName, requireRole, type Profile } from "@/lib/auth";
import { escapeHtml, sendEmail } from "@/lib/email";
import { createClient } from "@/lib/supabase/server";
import { calculate, spreadOverMeals, type Sex } from "@/lib/diet-calculator";
import { easternDate } from "@/lib/week";

type Result = { ok: true; message?: string } | { ok: false; error: string };

// Every action runs as the signed-in coach: the database only lets the
// client's own coach (or an admin) create or change their plans.

const done = (clientId: string): Result => {
  revalidatePath(`/coach/plans/${clientId}`);
  revalidatePath("/coach/plans");
  revalidatePath("/plan");
  return { ok: true };
};
const fail = (where: string, message?: string): Result => {
  if (message) console.error(`${where}:`, message);
  return { ok: false, error: "That didn't save. You may not be this client's coach, or the connection dropped." };
};

const STARTER_MEALS = [
  ...[1, 2, 3, 4, 5].map((n) => ({ day_type: "low" as const, section: "regular", name: `Meal ${n}`, position: n, timing: null })),
  ...(["med", "high"] as const).flatMap((day) => [
    { day_type: day, section: "training", name: "Pre-workout meal", position: 1, timing: "1 to 1.5 hrs before" },
    { day_type: day, section: "training", name: "Intra-workout shake", position: 2, timing: "Sip during" },
    { day_type: day, section: "training", name: "Post-workout meal", position: 3, timing: "Within 1 hr after" },
    ...[1, 2, 3].map((n) => ({ day_type: day, section: "regular", name: `Meal ${n}`, position: n, timing: null })),
  ]),
];

/**
 * A first diet plan with the usual meals. When the client has a check-in
 * weight, the meals start filled from the targets calculator (at maintenance
 * until the coach picks a goal), so the coach adjusts rather than starts from zero.
 */
export async function createDietPlan(clientId: string): Promise<Result> {
  const coach = await requireRole("coach", "admin");
  const supabase = await createClient();
  const [{ data: stats }, { data: latest }, { data: scan }] = await Promise.all([
    supabase.from("clients").select("sex, birth_date, height_in, start_weight").eq("id", clientId).maybeSingle(),
    supabase
      .from("check_ins")
      .select("current_weight")
      .eq("client_id", clientId)
      .not("current_weight", "is", null)
      .order("week", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("intake_assessments")
      .select("body_scan")
      .eq("client_id", clientId)
      .order("assessed_on", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const scanFat = (scan?.body_scan as Record<string, number> | null)?.body_fat_pct;
  const bodyFat = scanFat != null ? Number(scanFat) : null;
  const scanBmr = (scan?.body_scan as Record<string, number> | null)?.bmr;
  const raw = latest?.current_weight ?? stats?.start_weight ?? null;
  const weight = raw != null ? Number(raw) : null;
  const targets = calculate({
    sex: (stats?.sex ?? null) as Sex | null,
    birthDate: stats?.birth_date ?? null,
    heightIn: stats?.height_in != null ? Number(stats.height_in) : null,
    weightLb: weight,
    bodyFat,
    measuredBmr: scanBmr != null ? Number(scanBmr) : null,
    goal: null,
    experience: null,
    activity: null,
    adjustPct: null,
    calorieTarget: null,
    proteinPerLb: null,
    fatPct: null,
    today: easternDate(),
  });

  const { data: plan, error } = await supabase
    .from("diet_plans")
    .insert({ client_id: clientId, name: "Diet plan", status: "draft", created_by: coach.id, body_weight: weight, est_body_fat: bodyFat })
    .select("id")
    .single();
  if (error || !plan) return fail("createDietPlan", error?.message);
  const filled = new Map(targets ? spreadOverMeals(STARTER_MEALS, targets.days).map((f) => [f.meal, f]) : []);
  const meals = await supabase.from("diet_meals").insert(
    STARTER_MEALS.map((m) => {
      const f = filled.get(m);
      return { ...m, plan_id: plan.id, ...(f ? { protein: f.protein, carbs: f.carbs, added_fat: f.added_fat } : {}) };
    }),
  );
  if (meals.error) return fail("createDietPlan meals", meals.error.message);
  return done(clientId);
}

/** A first program: four empty training days. */
export async function createProgram(clientId: string): Promise<Result> {
  const coach = await requireRole("coach", "admin");
  const supabase = await createClient();
  const { data: program, error } = await supabase
    .from("programs")
    .insert({ client_id: clientId, name: "Block 1", status: "draft", created_by: coach.id })
    .select("id")
    .single();
  if (error || !program) return fail("createProgram", error?.message);
  const days = await supabase.from("program_days").insert(
    ["Day A", "Day B", "Day C", "Day D"].map((label, i) => ({ program_id: program.id, label, position: i + 1 })),
  );
  if (days.error) return fail("createProgram days", days.error.message);
  return done(clientId);
}

/** Copies the live version into a draft to edit; the client keeps seeing the live one. */
export async function startNewVersion(kind: "diet" | "program", id: string, clientId: string): Promise<Result> {
  await requireRole("coach", "admin");
  const supabase = await createClient();
  const { error } = await supabase.rpc(kind === "diet" ? "copy_diet_plan" : "copy_program", kind === "diet" ? { plan: id } : { program: id });
  return error ? fail("startNewVersion", error.message) : done(clientId);
}

/** Makes a draft live. The previous live version is archived, not deleted. */
export async function sendToClient(kind: "diet" | "program", id: string, clientId: string): Promise<Result> {
  const coach = await requireRole("coach", "admin");
  const supabase = await createClient();
  const table = kind === "diet" ? "diet_plans" : "programs";
  const { data: row } = await supabase.from(table).select("live_from").eq("id", id).maybeSingle();
  const { error } = await supabase
    .from(table)
    .update({ status: "live", live_from: row?.live_from ?? easternDate(), created_by: coach.id })
    .eq("id", id);
  if (error) return fail("sendToClient", error.message);
  done(clientId);
  return { ok: true, message: `Sent. ${await emailClient(kind, clientId, coach)}` };
}

/** Emails the client that their live plan changed (after editing a live plan in place). */
export async function notifyClient(kind: "diet" | "program", clientId: string): Promise<Result> {
  const coach = await requireRole("coach", "admin");
  // Only the client's coach (or an admin) can read their live plan; that's the check.
  const supabase = await createClient();
  const { data: live } = await supabase
    .from(kind === "diet" ? "diet_plans" : "programs")
    .select("id")
    .eq("client_id", clientId)
    .eq("status", "live")
    .maybeSingle();
  if (!live) return { ok: false, error: "This client has no live plan you can send." };
  return { ok: true, message: await emailClient(kind, clientId, coach) };
}

async function emailClient(
  kind: "diet" | "program",
  clientId: string,
  coach: Pick<Profile, "full_name" | "email">,
): Promise<string> {
  const supabase = await createClient();
  const { data: client } = await supabase.from("profiles").select("email, full_name").eq("id", clientId).maybeSingle();
  if (!client) return "Couldn't find the client's email, so no email went out.";

  const h = await headers();
  const link = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}/plan?tab=${kind}`;
  const what = kind === "diet" ? "diet plan" : "training program";
  const coachName = firstName(coach);
  const clientName = firstName(client);

  const res = await sendEmail({
    to: client.email,
    replyTo: coach.email,
    subject: `Coach ${coachName} updated your ${what}`,
    text: `Hi ${clientName},\n\nCoach ${coachName} updated your ${what}. Take a look before your next session: ${link}\n\n— Oak Fitness`,
    html: `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:520px;color:#1c1c1c">
<p style="font-size:16px">Hi ${escapeHtml(clientName)},</p>
<p style="font-size:16px;line-height:1.5">Coach ${escapeHtml(coachName)} updated your ${what}. Take a look before your next session.</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#555a2e;color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:12px">See your ${what}</a></p>
<p style="font-size:13px;color:#5f6058">Oak Fitness</p>
</div>`,
  });
  return res.sent ? `${clientName} gets an email now.` : `The email didn't go out. ${res.reason}`;
}

/** Throws away a draft (never a live or archived version). */
export async function discardDraft(kind: "diet" | "program", id: string, clientId: string): Promise<Result> {
  await requireRole("coach", "admin");
  const supabase = await createClient();
  const { error } = await supabase
    .from(kind === "diet" ? "diet_plans" : "programs")
    .delete()
    .eq("id", id)
    .eq("status", "draft");
  return error ? fail("discardDraft", error.message) : done(clientId);
}

"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { easternDate } from "@/lib/week";

type Result = { ok: true } | { ok: false; error: string };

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
  ...[1, 2, 3, 4, 5].map((n) => ({ day_type: "low", section: "regular", name: `Meal ${n}`, position: n, timing: null })),
  ...(["med", "high"] as const).flatMap((day) => [
    { day_type: day, section: "training", name: "Pre-workout meal", position: 1, timing: "1 to 1.5 hrs before" },
    { day_type: day, section: "training", name: "Intra-workout shake", position: 2, timing: "Sip during" },
    { day_type: day, section: "training", name: "Post-workout meal", position: 3, timing: "Within 1 hr after" },
    ...[1, 2, 3].map((n) => ({ day_type: day, section: "regular", name: `Meal ${n}`, position: n, timing: null })),
  ]),
];

/** A first diet plan with the usual meals and empty targets. */
export async function createDietPlan(clientId: string): Promise<Result> {
  const coach = await requireRole("coach", "admin");
  const supabase = await createClient();
  const { data: plan, error } = await supabase
    .from("diet_plans")
    .insert({ client_id: clientId, name: "Diet plan", status: "draft", created_by: coach.id })
    .select("id")
    .single();
  if (error || !plan) return fail("createDietPlan", error?.message);
  const meals = await supabase.from("diet_meals").insert(STARTER_MEALS.map((m) => ({ ...m, plan_id: plan.id })));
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
  return error ? fail("sendToClient", error.message) : done(clientId);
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

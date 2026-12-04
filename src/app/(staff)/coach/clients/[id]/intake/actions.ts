"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { FIVE_REP_MAX_LIFTS, MOBILITY_TESTS, SCAN_METRICS, scanLabel } from "@/lib/intake";
import { createClient } from "@/lib/supabase/server";

export type IntakeState = { status: "idle" | "saved" | "error"; message?: string };

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim() || null;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Saves the client's standing info and their intake assessment (the Overview tab). */
export async function saveIntake(_prev: IntakeState, f: FormData): Promise<IntakeState> {
  await requireRole("coach", "admin");
  const clientId = String(f.get("client_id") ?? "");
  const intakeId = text(f, "intake_id");
  const supabase = await createClient();

  const startDate = text(f, "start_date");
  const status = f.get("status") === "paused" ? "paused" : "active";
  const clientType = f.get("client_type") === "in_gym" ? "in_gym" : "online";
  const sex = f.get("sex") === "male" ? "male" : f.get("sex") === "female" ? "female" : null;
  const birthDate = text(f, "birth_date");
  const ft = Number(text(f, "height_ft") ?? "");
  const inches = Number((text(f, "height_inches") ?? "0").replace(",", "."));
  const height = text(f, "height_ft") && Number.isFinite(ft) && Number.isFinite(inches) ? ft * 12 + inches : null;
  if (height != null && (height < 36 || height > 96)) {
    return { status: "error", message: "Height should be between 3 and 8 feet." };
  }
  // Body scan numbers: strip units people copy along ("229.7lbs", "18.7%").
  const bodyScan: Record<string, number> = {};
  for (const m of SCAN_METRICS) {
    const raw = text(f, `scan:${m.key}`)?.toLowerCase().replace(",", ".").replace(/\s*(lbs?|pounds?|%|kcal|yrs?|bpm)\.?$/, "");
    if (!raw) continue;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > m.max) {
      return { status: "error", message: `Body scan: ${scanLabel(m)} should be a number between 0 and ${m.max}.` };
    }
    bodyScan[m.key] = Math.round(n * 10) / 10;
  }
  const weightText = text(f, "start_weight")?.toLowerCase().replace(",", ".").replace(/\s*(lbs?|pounds?)\.?$/, "") ?? null;
  const startWeight = weightText ? Number(weightText) : (bodyScan.weight ?? null);
  if (startWeight != null && !(Number.isFinite(startWeight) && startWeight >= 40 && startWeight <= 700)) {
    return { status: "error", message: "Starting weight should be a number of pounds between 40 and 700." };
  }
  // Row-level security: only this client's coach or an admin can write these.
  const client = await supabase
    .from("clients")
    .update({
      start_date: startDate && DATE.test(startDate) ? startDate : null,
      initial_goals: text(f, "initial_goals"),
      injuries: text(f, "injuries"),
      status,
      client_type: clientType,
      sex,
      birth_date: birthDate && DATE.test(birthDate) ? birthDate : null,
      height_in: height != null ? Math.round(height * 10) / 10 : null,
      start_weight: startWeight != null ? Math.round(startWeight * 10) / 10 : null,
    })
    .eq("id", clientId)
    .select("id")
    .maybeSingle();
  if (client.error || !client.data) {
    if (client.error) console.error("saveIntake client:", client.error.message);
    return { status: "error", message: "Couldn't save. You may not be this client's coach." };
  }

  const pick = (names: readonly string[], prefix: string) =>
    Object.fromEntries(names.map((n) => [n, text(f, `${prefix}:${n}`)]).filter(([, v]) => v));
  const assessedOn = text(f, "assessed_on");
  const intake = {
    client_id: clientId,
    assessed_on: assessedOn && DATE.test(assessedOn) ? assessedOn : new Date().toISOString().slice(0, 10),
    primary_goal: text(f, "primary_goal"),
    injuries_considerations: text(f, "injuries_considerations"),
    program_thoughts: text(f, "program_thoughts"),
    summary: text(f, "summary"),
    body_composition_notes: text(f, "body_composition_notes"),
    mobility_summary: text(f, "mobility_summary"),
    mobility_results: pick([...MOBILITY_TESTS.passive, ...MOBILITY_TESTS.active], "mobility"),
    five_rep_maxes: pick(FIVE_REP_MAX_LIFTS, "max"),
    body_scan: bodyScan,
  };
  const res = intakeId
    ? await supabase.from("intake_assessments").update(intake).eq("id", intakeId).eq("client_id", clientId)
    : await supabase.from("intake_assessments").insert(intake);
  if (res.error) {
    console.error("saveIntake:", res.error.message);
    return { status: "error", message: "Saved the client's details, but not the assessment. Try again." };
  }

  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath(`/coach/clients/${clientId}/intake`);
  revalidatePath("/coach/clients");
  return { status: "saved", message: "Saved." };
}

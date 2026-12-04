"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { nextWeekNumber, startOfCheckInWeek } from "@/lib/week";

export type CheckInInput = {
  current_goals: string;
  goal_changes: string;
  current_weight: string;
  previous_weight: string;
  strength_energy: string;
  supplements: string;
  has_deviations: boolean;
  deviations: string;
  additional_info: string;
};

export type SaveResult =
  | { ok: true; id: string; clientId: string }
  | { ok: false; error: string; missing?: string[] };

const clean = (s: string) => s.trim() || null;

// Wide enough for teens and smaller adults; only catches typos.
const MIN_WEIGHT = 40;
const MAX_WEIGHT = 700;

/** Pounds from what the client typed ("95", "95.5", "95 lbs"), or null if it isn't a sensible weight. */
function parseWeight(s: string) {
  const t = s.trim().toLowerCase().replace(",", ".").replace(/\s*(lbs?|pounds?)\.?$/, "");
  const n = Number(t);
  return t && Number.isFinite(n) && n >= MIN_WEIGHT && n <= MAX_WEIGHT ? Math.round(n * 10) / 10 : null;
}

/** Sends (or, until the coach reviews it, updates) this week's check-in. */
export async function saveCheckIn(input: CheckInInput): Promise<SaveResult> {
  const profile = await requireRole("client");
  const supabase = await createClient();

  const [{ data: client }, { data: recent }] = await Promise.all([
    supabase.from("clients").select("start_date").eq("id", profile.id).maybeSingle(),
    supabase
      .from("check_ins")
      .select("id, week, sent_at, current_weight, reviewed_at")
      .eq("client_id", profile.id)
      .order("week", { ascending: false })
      .limit(2),
  ]);

  const weekStart = startOfCheckInWeek();
  const current = recent?.[0] && new Date(recent[0].sent_at) >= weekStart ? recent[0] : null;
  const previous = current ? recent?.[1] : recent?.[0];

  if (current?.reviewed_at) {
    return { ok: false, error: "Your coach has already reviewed this week's check-in." };
  }

  const currentWeight = parseWeight(input.current_weight);
  // Last week's weight comes from the previous check-in when there is one.
  const previousWeight =
    previous?.current_weight != null ? Number(previous.current_weight) : parseWeight(input.previous_weight);

  const missing: string[] = [];
  const badWeight: string[] = [];
  if (!clean(input.current_goals)) missing.push("Current goals");
  if (currentWeight == null) (input.current_weight.trim() ? badWeight : missing).push("Current weight");
  if (previousWeight == null) (input.previous_weight.trim() ? badWeight : missing).push("Last week's weight");
  if (!clean(input.strength_energy)) missing.push("Strength and energy");
  if (!clean(input.supplements)) missing.push("Current supplements");
  if (input.has_deviations && !clean(input.deviations)) missing.push("Deviations");
  if (missing.length) {
    return { ok: false, error: `Fill in: ${missing.join(", ")}.`, missing: [...missing, ...badWeight] };
  }
  if (badWeight.length) {
    return {
      ok: false,
      error: `Enter ${badWeight.join(" and ").toLowerCase()} in pounds, as a number between ${MIN_WEIGHT} and ${MAX_WEIGHT}.`,
      missing: badWeight,
    };
  }

  const fields = {
    current_goals: clean(input.current_goals),
    goal_changes: clean(input.goal_changes),
    current_weight: currentWeight,
    previous_weight: previousWeight,
    strength_energy: clean(input.strength_energy),
    supplements: clean(input.supplements),
    has_deviations: input.has_deviations,
    deviations: input.has_deviations ? clean(input.deviations) : null,
    additional_info: clean(input.additional_info),
  };

  const query = current
    ? supabase.from("check_ins").update(fields).eq("id", current.id)
    : supabase.from("check_ins").insert({
        ...fields,
        client_id: profile.id,
        week: nextWeekNumber(client?.start_date ?? null, recent?.[0]?.week ?? null),
      });
  const { data, error } = await query.select("id").single();

  if (error || !data) {
    console.error("saveCheckIn:", error?.message);
    return { ok: false, error: "Couldn't send your check-in. Try again in a minute." };
  }

  revalidatePath("/check-in");
  revalidatePath("/history");
  return { ok: true, id: data.id, clientId: profile.id };
}

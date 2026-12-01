"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getClientSettings } from "@/lib/client-settings";
import { createClient } from "@/lib/supabase/server";
import { easternDate } from "@/lib/week";

/** A client logs what they lifted on one exercise in one week. */
export async function logPerformance(exerciseId: string, week: number, performance: string) {
  await requireRole("client");
  if ((await getClientSettings()).inGym) return { ok: false as const, error: "Your coach logs your sessions at the gym." };
  const value = performance.trim().slice(0, 200) || null;
  const supabase = await createClient();
  // Only performance and the date: the database won't let a client touch the
  // coach's sets x reps or notes, and only on their own live program.
  const { error } = await supabase
    .from("program_entries")
    .upsert(
      { exercise_id: exerciseId, week, performance: value, done_on: value ? easternDate() : null },
      { onConflict: "exercise_id,week" },
    );
  if (error) {
    console.error("logPerformance:", error.message);
    return { ok: false as const, error: "Couldn't save. Try again." };
  }
  revalidatePath("/plan");
  return { ok: true as const };
}

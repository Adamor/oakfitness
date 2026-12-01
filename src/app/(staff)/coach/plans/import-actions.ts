"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { readProgramWorkbook } from "@/lib/export/import";
import { createClient } from "@/lib/supabase/server";
import { easternDate } from "@/lib/week";

export type ImportState = { status: "idle" | "done" | "error"; message?: string; warnings?: string[] };

const MAX_BYTES = 4 * 1024 * 1024;

/**
 * Imports a filled-in Oak programming spreadsheet for one client:
 *   Overview tab → a new intake assessment (earlier ones are kept);
 *   Program tab  → a new DRAFT program, replacing any unsent draft. The live
 *                  program stays until the coach presses Save + send.
 * Runs as the signed-in coach, so row-level security only allows it for
 * their own clients (or any client, for admins).
 */
export async function importFromExcel(_prev: ImportState, f: FormData): Promise<ImportState> {
  const coach = await requireRole("coach", "admin");
  const clientId = String(f.get("client_id") ?? "");
  const file = f.get("file");
  if (!(file instanceof File) || !file.size) return { status: "error", message: "Choose an Excel file first." };
  if (file.size > MAX_BYTES) return { status: "error", message: "That file is over 4 MB. Save it as .xlsx without images and try again." };

  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("id").eq("id", clientId).maybeSingle();
  if (!client) return { status: "error", message: "This client isn't one of yours." };

  const parsed = await readProgramWorkbook(Buffer.from(await file.arrayBuffer()));
  if (!parsed.intake && !parsed.program) {
    return { status: "error", message: "Nothing to import from that file.", warnings: parsed.warnings };
  }

  const done: string[] = [];

  if (parsed.intake) {
    const { error } = await supabase
      .from("intake_assessments")
      .insert({ ...parsed.intake, assessed_on: parsed.intake.assessed_on ?? easternDate(), client_id: clientId });
    if (error) {
      console.error("import intake:", error.message);
      return { status: "error", message: "Couldn't save the assessment, so nothing was imported." };
    }
    const n = Object.keys(parsed.intake.mobility_results).length;
    done.push(`the assessment${n ? ` (${n} mobility result${n === 1 ? "" : "s"})` : ""}`);
  }

  if (parsed.program) {
    const p = parsed.program;
    // Replace an unsent draft; never touch the live or archived versions.
    await supabase.from("programs").delete().eq("client_id", clientId).eq("status", "draft");
    const { data: program, error } = await supabase
      .from("programs")
      .insert({
        client_id: clientId,
        name: p.name,
        weeks: p.weeks,
        live_from: p.live_from,
        injuries: p.injuries,
        goals_notes: p.goals_notes,
        status: "draft",
        created_by: coach.id,
      })
      .select("id")
      .single();
    if (error || !program) {
      console.error("import program:", error?.message);
      return { status: "error", message: `Saved ${done.join(" and ") || "nothing"}, but couldn't create the program.`, warnings: parsed.warnings };
    }

    const fail = async (where: string, message?: string) => {
      console.error(`import ${where}:`, message);
      await supabase.from("programs").delete().eq("id", program.id); // no half-imported draft
      return {
        status: "error" as const,
        message: `Saved ${done.join(" and ") || "nothing"}, but the program couldn't be imported. Nothing else changed.`,
        warnings: parsed.warnings,
      };
    };

    let exerciseCount = 0;
    for (const [i, day] of p.days.entries()) {
      const { data: d, error: dayErr } = await supabase
        .from("program_days")
        .insert({ program_id: program.id, label: day.label, position: i + 1 })
        .select("id")
        .single();
      if (dayErr || !d) return fail("day", dayErr?.message);
      for (const [j, ex] of day.exercises.entries()) {
        const { data: e, error: exErr } = await supabase
          .from("program_exercises")
          .insert({ day_id: d.id, name: ex.name, position: j + 1 })
          .select("id")
          .single();
        if (exErr || !e) return fail("exercise", exErr?.message);
        exerciseCount++;
        if (ex.entries.length) {
          const { error: enErr } = await supabase.from("program_entries").insert(ex.entries.map((en) => ({ ...en, exercise_id: e.id })));
          if (enErr) return fail("entries", enErr.message);
        }
      }
    }
    done.push(`a draft program "${p.name}" (${p.days.length} day${p.days.length === 1 ? "" : "s"}, ${exerciseCount} exercises, ${p.weeks} weeks)`);
  }

  revalidatePath(`/coach/plans/${clientId}`);
  revalidatePath(`/coach/clients/${clientId}`);
  revalidatePath(`/coach/clients/${clientId}/intake`);
  return {
    status: "done",
    message: `Imported ${done.join(" and ")}.${parsed.program ? " Check the program below, then press Save + send to client." : ""}`,
    warnings: parsed.warnings,
  };
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { FOOD_COLUMNS, MEAL_COLUMNS, type Food, type Meal } from "@/lib/plans";
import { easternDate } from "@/lib/week";
import type { ExportData } from "./build";

type Version = "live" | "draft";

/**
 * Everything the export needs for one client, read as the signed-in person:
 * row-level security means a client gets only their own data (and only live
 * plans), a coach only their own clients. Returns null if the client isn't
 * visible.
 *
 * `prefer: "draft"` (the Plan builder) uses a draft where one exists.
 */
export async function loadExportData(
  supabase: SupabaseClient,
  clientId: string,
  prefer: Version = "live",
): Promise<ExportData | null> {
  const { data: client } = await supabase
    .from("clients")
    .select("id, initial_goals, injuries, diet_enabled, profile:profiles!clients_id_fkey(full_name, email)")
    .eq("id", clientId)
    .returns<{ id: string; initial_goals: string | null; injuries: string | null; diet_enabled: boolean; profile: { full_name: string | null; email: string } | null }[]>()
    .maybeSingle();
  if (!client) return null;

  const pick = <T extends { status: string }>(rows: T[] | null) =>
    (prefer === "draft" ? rows?.find((r) => r.status === "draft") : undefined) ?? rows?.find((r) => r.status === "live") ?? null;

  const [intakeRes, dietsRes, programsRes, foodsRes, listRes, checkInsRes] = await Promise.all([
    supabase.from("intake_assessments").select("*").eq("client_id", clientId).order("assessed_on", { ascending: false }).limit(1),
    supabase.from("diet_plans").select("*").eq("client_id", clientId).in("status", ["live", "draft"]),
    supabase.from("programs").select("*").eq("client_id", clientId).in("status", ["live", "draft"]),
    supabase.from("foods").select(FOOD_COLUMNS).not("macro", "is", null).order("position").returns<Food[]>(),
    supabase.from("foods").select("name, list_category, food_group").not("list_category", "is", null).order("position"),
    supabase.from("check_ins").select("*, check_in_photos(count)").eq("client_id", clientId).order("week"),
  ]);

  const diet = pick(dietsRes.data);
  const program = pick(programsRes.data);

  const [mealsRes, daysRes] = await Promise.all([
    diet ? supabase.from("diet_meals").select(MEAL_COLUMNS).eq("plan_id", diet.id).returns<Meal[]>() : Promise.resolve({ data: [] as Meal[] }),
    program
      ? supabase
          .from("program_days")
          .select("label, position, program_exercises(name, position, program_entries(week, sets_reps, performance, notes, done_on))")
          .eq("program_id", program.id)
          .order("position")
      : Promise.resolve({ data: [] }),
  ]);

  type EntryRow = { week: number; sets_reps: string | null; performance: string | null; notes: string | null; done_on: string | null };
  type DayRow = { label: string; position: number; program_exercises: { name: string; position: number; program_entries: EntryRow[] }[] };
  const intake = intakeRes.data?.[0] ?? null;

  return {
    client: {
      name: client.profile?.full_name ?? client.profile?.email ?? "Client",
      initialGoals: client.initial_goals,
      injuries: client.injuries,
      dietEnabled: client.diet_enabled,
    },
    intake: intake
      ? {
          ...intake,
          mobility_results: (intake.mobility_results ?? {}) as Record<string, string>,
          five_rep_maxes: (intake.five_rep_maxes ?? {}) as Record<string, string>,
          body_scan: (intake.body_scan ?? {}) as Record<string, number>,
        }
      : null,
    diet: diet
      ? {
          name: diet.name,
          live_from: diet.live_from,
          body_weight: diet.body_weight,
          est_body_fat: diet.est_body_fat,
          notes: { low: diet.low_day_notes, med: diet.med_day_notes, high: diet.high_day_notes },
          meals: mealsRes.data ?? [],
        }
      : null,
    foods: foodsRes.data ?? [],
    foodList: (listRes.data ?? []) as ExportData["foodList"],
    program: program
      ? {
          name: program.name,
          weeks: program.weeks,
          live_from: program.live_from,
          injuries: program.injuries,
          goals_notes: program.goals_notes,
          days: ((daysRes.data ?? []) as DayRow[]).map((d) => ({
            label: d.label,
            exercises: [...d.program_exercises]
              .sort((a, b) => a.position - b.position)
              .map((e) => ({ name: e.name, entries: e.program_entries })),
          })),
        }
      : null,
    checkIns: (checkInsRes.data ?? []).map((c) => ({
      ...c,
      photos: (c.check_in_photos as { count: number }[] | null)?.[0]?.count ?? 0,
    })),
    today: easternDate(),
  };
}

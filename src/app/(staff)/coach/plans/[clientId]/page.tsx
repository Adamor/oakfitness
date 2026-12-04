import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { coachNames } from "@/lib/coaches";
import { FOOD_COLUMNS, MEAL_COLUMNS, type Food, type Meal } from "@/lib/plans";
import { ExportButton } from "@/components/export-button";
import { createClient } from "@/lib/supabase/server";
import { easternDate } from "@/lib/week";
import { DietBuilder, type DietPlan } from "./diet-builder";
import { ProgramBuilder, type Day, type Entry, type Program } from "./program-builder";
import { DietSwitch } from "./diet-switch";
import { ImportPanel } from "./import-panel";
import { CreateButton } from "./version-bar";
import type { ClientStats } from "./targets-panel";

export const metadata: Metadata = { title: "Plan builder" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Edit the draft when there is one, otherwise the live version. */
function working<T extends { status: string }>(rows: T[] | null) {
  const list = rows ?? [];
  const live = list.find((r) => r.status === "live") ?? null;
  const draft = list.find((r) => r.status === "draft") ?? null;
  return { edit: draft ?? live, live };
}

export default async function PlanBuilderPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  if (!UUID.test(clientId)) notFound();
  const supabase = await createClient();

  // Row-level security: another coach's client comes back as nothing.
  const { data: row } = await supabase
    .from("clients")
    .select("id, diet_enabled, sex, birth_date, height_in, start_weight, profile:profiles!clients_id_fkey(full_name, email, coach_id)")
    .eq("id", clientId)
    .returns<
      ({ id: string; diet_enabled: boolean; start_weight: number | null; profile: { full_name: string | null; email: string; coach_id: string | null } | null } & ClientStats)[]
    >()
    .maybeSingle();
  if (!row?.profile) notFound();
  const client = { id: row.id, diet_enabled: row.diet_enabled, ...row.profile };
  const stats: ClientStats = { sex: row.sex, birth_date: row.birth_date, height_in: row.height_in != null ? Number(row.height_in) : null };

  const [{ data: diets }, { data: programs }, { data: foods }, coaches, { data: lastWeighIn }, { data: scan }] = await Promise.all([
    supabase.from("diet_plans").select("*").eq("client_id", clientId).neq("status", "archived").order("created_at", { ascending: false }),
    supabase.from("programs").select("*").eq("client_id", clientId).neq("status", "archived").order("created_at", { ascending: false }),
    supabase.from("foods").select(FOOD_COLUMNS).not("macro", "is", null).order("position").returns<Food[]>(),
    coachNames(supabase, [client.coach_id]),
    supabase
      .from("check_ins")
      .select("week, current_weight")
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
  const scanBmr = (scan?.body_scan as Record<string, number> | null)?.bmr;

  const diet = working<DietPlan>(diets);
  const program = working<Program>(programs);

  const [{ data: meals }, { data: dayRows }] = await Promise.all([
    diet.edit
      ? supabase.from("diet_meals").select(MEAL_COLUMNS).eq("plan_id", diet.edit.id).returns<Meal[]>()
      : Promise.resolve({ data: [] as Meal[] }),
    program.edit
      ? supabase
          .from("program_days")
          .select("id, label, position, program_exercises(id, name, position, program_entries(exercise_id, week, sets_reps, performance, notes))")
          .eq("program_id", program.edit.id)
          .order("position")
          .returns<(Omit<Day, "exercises"> & { program_exercises: (Day["exercises"][number] & { program_entries: Entry[] })[] })[]>()
      : Promise.resolve({ data: [] }),
  ]);

  const days: Day[] = (dayRows ?? []).map((d) => ({
    id: d.id,
    label: d.label,
    position: d.position,
    exercises: d.program_exercises.map(({ id, name, position }) => ({ id, name, position })),
  }));
  const entries = (dayRows ?? []).flatMap((d) => d.program_exercises.flatMap((e) => e.program_entries));
  const name = client.full_name ?? client.email;
  const coach = coaches.get(client.coach_id ?? "");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-oak-muted">
          <Link href={`/coach/clients/${client.id}`} className="hover:underline">
            {name}
          </Link>
          {coach && ` · Coach ${coach.split(" ")[0]}`}
        </p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{(client.diet_enabled ? diet.edit?.name : null) ?? program.edit?.name ?? "New plan"}</h1>
      </div>
        <div className="flex flex-wrap gap-2">
        <ImportPanel clientId={client.id} />
        <ExportButton
          clientId={client.id}
          draft={diet.edit?.status === "draft" || program.edit?.status === "draft"}
          label="Export to Excel"
        />
        </div>
      </div>

      <DietSwitch clientId={client.id} enabled={client.diet_enabled} />

      {!client.diet_enabled ? null : diet.edit ? (
        <DietBuilder
          key={diet.edit.id}
          clientId={client.id}
          athlete={name}
          plan={diet.edit}
          meals={meals ?? []}
          foods={foods ?? []}
          liveName={diet.edit.status === "draft" ? diet.live?.name ?? null : null}
          stats={stats}
          today={easternDate()}
          scanBodyFat={scanFat != null ? Number(scanFat) : null}
          scanBmr={scanBmr != null ? Number(scanBmr) : null}
          checkInWeight={
            lastWeighIn
              ? { weight: Number(lastWeighIn.current_weight), from: `the week ${lastWeighIn.week} check-in` }
              : row.start_weight != null
                ? { weight: Number(row.start_weight), from: "the starting weight on the Intake page" }
                : null
          }
        />
      ) : (
        <CreateButton kind="diet" clientId={client.id} />
      )}

      {program.edit ? (
        <ProgramBuilder
          key={program.edit.id}
          clientId={client.id}
          program={program.edit}
          days={days}
          entries={entries}
          liveName={program.edit.status === "draft" ? program.live?.name ?? null : null}
        />
      ) : (
        <CreateButton kind="program" clientId={client.id} />
      )}
    </div>
  );
}

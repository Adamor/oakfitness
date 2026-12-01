import type { Metadata } from "next";
import Link from "next/link";
import { ClientHeader } from "@/components/client-header";
import { ExportButton } from "@/components/export-button";
import { getProfile } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getClientSettings } from "@/lib/client-settings";
import {
  DAY_TYPES,
  FOOD_COLUMNS,
  MEAL_COLUMNS,
  currentProgramWeek,
  dayTotals,
  mealPortions,
  sortMeals,
  weekDate,
  type DayType,
  type Food,
  type Meal,
} from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import { TZ, easternDate } from "@/lib/week";
import { PerformanceInput } from "./performance-input";

export const metadata: Metadata = { title: "My plan" };

type Search = { tab?: string; day?: string; pday?: string; week?: string };

const shortDate = (d: Date | string) =>
  new Date(d).toLocaleDateString("en-US", { timeZone: TZ, month: "short", day: "numeric" });

export default async function PlanPage({ searchParams }: { searchParams: Promise<Search> }) {
  const params = await searchParams;
  const profile = (await getProfile())!;
  const supabase = await createClient();
  const { dietEnabled, inGym } = await getClientSettings();
  // In-gym clients only use the app for check-ins.
  if (inGym) redirect("/check-in");

  // Row-level security only returns this client's live plan and program.
  const [{ data: diet }, { data: program }, { data: coach }] = await Promise.all([
    supabase.from("diet_plans").select("*").eq("client_id", profile.id).eq("status", "live").maybeSingle(),
    supabase.from("programs").select("*").eq("client_id", profile.id).eq("status", "live").maybeSingle(),
    profile.coach_id
      ? supabase.from("profiles").select("id, full_name").eq("id", profile.coach_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  // Programming-only clients (diet switched off by their coach) only get the Program tab.
  const tab = !dietEnabled || params.tab === "program" || (!diet && program) ? "program" : "diet";
  const current = tab === "program" ? program : diet;
  const by = current?.created_by && current.created_by === coach?.id ? coach?.full_name?.split(" ")[0] : null;

  return (
    <>
      <ClientHeader
        title={current?.name ?? "My plan"}
        subtitle={
          current ? `Updated${by ? ` by ${by}` : ""} on ${shortDate(current.updated_at)}` : "Diet and program from your coach"
        }
        aside={diet || program ? <ExportButton clientId={profile.id} className="inline-flex items-center gap-2 rounded-full border border-oak-line px-4 py-2 text-lg font-semibold" /> : undefined}
      />
      {dietEnabled && (
      <nav className="border-b border-oak-line bg-white">
        <div className="mx-auto flex max-w-xl gap-8 px-5">
          {(["diet", "program"] as const).map((t) => (
            <Link
              key={t}
              href={`/plan?tab=${t}`}
              aria-current={tab === t ? "page" : undefined}
              className={`border-b-4 pb-3 text-xl font-semibold capitalize ${
                tab === t ? "border-oak-olive text-oak-ink" : "border-transparent text-oak-muted"
              }`}
            >
              {t}
            </Link>
          ))}
        </div>
      </nav>
      )}
      <main className="mx-auto max-w-xl space-y-4 px-4 py-5">
        {tab === "diet" ? (
          diet ? (
            <Diet planId={diet.id} notes={diet} day={(DAY_TYPES.find((d) => d.key === params.day)?.key ?? "med") as DayType} />
          ) : (
            <Empty>Your coach hasn&apos;t sent your diet plan yet.</Empty>
          )
        ) : program ? (
          <Program program={program} pday={params.pday} week={params.week} />
        ) : (
          <Empty>Your coach hasn&apos;t sent your program yet.</Empty>
        )}
      </main>
    </>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-oak-line bg-white p-6 text-oak-muted">{children}</p>;
}

async function Diet({
  planId,
  notes,
  day,
}: {
  planId: string;
  notes: { low_day_notes: string | null; med_day_notes: string | null; high_day_notes: string | null };
  day: DayType;
}) {
  const supabase = await createClient();
  const [{ data: meals }, { data: foodRows }] = await Promise.all([
    supabase.from("diet_meals").select(MEAL_COLUMNS).eq("plan_id", planId).returns<Meal[]>(),
    supabase.from("foods").select(FOOD_COLUMNS).not("macro", "is", null).returns<Food[]>(),
  ]);
  const foods = new Map((foodRows ?? []).map((f) => [f.id, f]));
  const dayMeals = sortMeals((meals ?? []).filter((m) => m.day_type === day));
  const t = dayTotals(dayMeals);
  const dayNotes = notes[`${day}_day_notes`];
  const sections = [
    { key: "training", title: "Training meals", hint: "fit around your session" },
    { key: "regular", title: "Regular meals", hint: "in order, 2.5 to 3 hrs apart" },
  ] as const;

  return (
    <>
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-oak-line/70 p-1">
        {DAY_TYPES.map((d) => (
          <Link
            key={d.key}
            href={`/plan?tab=diet&day=${d.key}`}
            aria-current={d.key === day ? "page" : undefined}
            className={`rounded-xl py-2 text-center ${d.key === day ? "bg-white shadow-sm" : ""}`}
          >
            <span className="block text-lg font-semibold">{d.label}</span>
            <span className="text-sm text-oak-muted">{d.hint}</span>
          </Link>
        ))}
      </div>

      <section className="rounded-2xl bg-oak-ink p-5 text-white">
        <div className="flex items-baseline justify-between">
          <p className="font-semibold tracking-wider text-oak-sage-light uppercase">{day} day</p>
          <p>
            <span className="text-4xl font-bold">{t.total.toLocaleString("en-US")}</span>{" "}
            <span className="font-semibold">kcal</span>
          </p>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {(
            [
              ["Protein", t.protein],
              ["Carbs", t.carbs],
              ["Added fat", t.fat],
            ] as const
          ).map(([label, g]) => (
            <div key={label} className="rounded-xl bg-oak-tile px-3 py-2">
              <p className="text-sm text-white/80">{label}</p>
              <p className="text-2xl font-bold">{g}g</p>
            </div>
          ))}
        </div>
      </section>

      {sections.map((s) => {
        const list = dayMeals.filter((m) => m.section === s.key);
        if (!list.length) return null;
        return (
          <section key={s.key} className="space-y-3">
            <h2 className="pt-2 text-sm font-bold tracking-wider text-oak-muted uppercase">
              {s.title} · <span className="normal-case">{s.hint}</span>
            </h2>
            {list.map((m) => (
              <article key={m.id} className="rounded-2xl border border-oak-line bg-white p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-xl font-semibold">{m.name}</h3>
                  {m.timing && <span className="shrink-0 text-oak-muted">{m.timing}</span>}
                </div>
                <p className="mt-1">{mealPortions(m, foods).join(" · ") || "—"}</p>
                <p className="mt-1 font-semibold text-oak-olive">
                  P {Number(m.protein)} · C {Number(m.carbs)} · F {Number(m.added_fat)}
                </p>
              </article>
            ))}
          </section>
        );
      })}

      {dayNotes && (
        <section className="rounded-2xl border border-oak-line bg-white p-5">
          <h2 className="font-semibold">Notes for {day} days</h2>
          <p className="mt-1 whitespace-pre-line text-oak-muted">{dayNotes}</p>
        </section>
      )}
    </>
  );
}

type Entry = { exercise_id: string; week: number; sets_reps: string | null; performance: string | null; notes: string | null };

async function Program({
  program,
  pday,
  week: weekParam,
}: {
  program: { id: string; weeks: number; live_from: string | null; injuries: string | null; goals_notes: string | null };
  pday?: string;
  week?: string;
}) {
  const supabase = await createClient();
  const { data: days } = await supabase
    .from("program_days")
    .select("id, label, position, program_exercises(id, name, position, program_entries(exercise_id, week, sets_reps, performance, notes))")
    .eq("program_id", program.id)
    .order("position")
    .returns<
      { id: string; label: string; position: number; program_exercises: { id: string; name: string; position: number; program_entries: Entry[] }[] }[]
    >();

  const list = days ?? [];
  const day = list.find((d) => d.id === pday) ?? list[0];
  const thisWeek = currentProgramWeek(program.live_from, program.weeks, easternDate());
  const w = Math.min(program.weeks, Math.max(1, Number(weekParam) || thisWeek));
  const date = weekDate(program.live_from, w);
  const link = (patch: { pday?: string; week?: number }) =>
    `/plan?tab=program&pday=${patch.pday ?? day?.id ?? ""}&week=${patch.week ?? w}`;

  return (
    <>
      {(program.injuries || program.goals_notes) && (
        <div className="space-y-2">
          {program.injuries && (
            <p className="rounded-2xl bg-oak-amber-bg p-4 text-oak-amber">
              <span className="font-semibold">Injuries:</span> {program.injuries}
            </p>
          )}
          {program.goals_notes && (
            <p className="rounded-2xl border border-oak-line bg-white p-4">
              <span className="font-semibold">Goals / notes:</span> {program.goals_notes}
            </p>
          )}
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto pb-1">
        {list.map((d) => (
          <Link
            key={d.id}
            href={link({ pday: d.id })}
            aria-current={d.id === day?.id ? "page" : undefined}
            className={`shrink-0 rounded-xl border px-4 py-2 font-semibold whitespace-nowrap ${
              d.id === day?.id ? "border-oak-ink bg-oak-ink text-white" : "border-oak-line bg-white"
            }`}
          >
            {d.label}
          </Link>
        ))}
      </div>

      <div className="flex items-center justify-between rounded-2xl border border-oak-line bg-white px-2 py-2">
        <Link
          href={link({ week: w - 1 })}
          aria-disabled={w <= 1}
          className={`rounded-lg px-4 py-2 text-xl font-semibold ${w <= 1 ? "pointer-events-none text-oak-line" : "hover:bg-oak-stone"}`}
          aria-label="Previous week"
        >
          ‹
        </Link>
        <p className="text-center">
          <span className="block text-lg font-semibold">
            Week {w} of {program.weeks}
            {w === thisWeek && " · this week"}
          </span>
          {date && <span className="text-sm text-oak-muted">Starts {date.toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "numeric", day: "numeric" })}</span>}
        </p>
        <Link
          href={link({ week: w + 1 })}
          aria-disabled={w >= program.weeks}
          className={`rounded-lg px-4 py-2 text-xl font-semibold ${w >= program.weeks ? "pointer-events-none text-oak-line" : "hover:bg-oak-stone"}`}
          aria-label="Next week"
        >
          ›
        </Link>
      </div>

      {[...(day?.program_exercises ?? [])]
        .sort((a, b) => a.position - b.position)
        .map((ex) => {
          const entry = ex.program_entries.find((e) => e.week === w);
          const last = ex.program_entries.find((e) => e.week === w - 1);
          return (
            <article key={`${ex.id}-${w}`} className="rounded-2xl border border-oak-line bg-white p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-xl font-semibold">{ex.name}</h3>
                <span className="shrink-0 text-lg font-semibold text-oak-olive">{entry?.sets_reps ?? "—"}</span>
              </div>
              {entry?.notes && <p className="mt-1 text-oak-muted">{entry.notes}</p>}
              {last?.performance && <p className="mt-1 text-sm text-oak-muted">Last week: {last.performance}</p>}
              <PerformanceInput
                exerciseId={ex.id}
                week={w}
                initial={entry?.performance ?? null}
                placeholder={last?.performance ? `e.g. ${last.performance}` : "e.g. 225: 6,6,6,6"}
              />
            </article>
          );
        })}
      {!day?.program_exercises.length && <Empty>No exercises on this day yet.</Empty>}
    </>
  );
}

"use client";

import { useMemo, useState } from "react";
import {
  DAY_TYPES,
  MEAL_COLUMNS,
  dayTotals,
  leanBodyMass,
  mealPortions,
  sortMeals,
  type DayType,
  type Food,
  type Meal,
  type Section,
} from "@/lib/plans";
import { spreadOverMeals, type Macros } from "@/lib/diet-calculator";
import { TargetsPanel, type CalcSettings, type ClientStats } from "./targets-panel";
import { SaveStatus, useSaver } from "./use-saver";
import { VersionBar } from "./version-bar";

export type DietPlan = CalcSettings & {
  id: string;
  name: string;
  status: "draft" | "live";
  live_from: string | null;
  body_weight: number | null;
  est_body_fat: number | null;
  low_day_notes: string | null;
  med_day_notes: string | null;
  high_day_notes: string | null;
};

const num = (s: string) => {
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : 0;
};

const cell = "rounded-lg border border-oak-line bg-white px-2 py-1.5 outline-none focus:border-oak-olive focus:ring-2 focus:ring-oak-olive/20";

export function DietBuilder({
  clientId,
  athlete,
  plan: initialPlan,
  meals: initialMeals,
  foods,
  liveName,
  stats,
  today,
  checkInWeight,
  scanBodyFat,
  scanBmr,
}: {
  clientId: string;
  athlete: string;
  stats: ClientStats;
  /** The latest check-in weight, used when the plan has no body weight. */
  checkInWeight: { weight: number; from: string } | null;
  /** Body fat % from the intake body scan, used when the plan has no estimate. */
  scanBodyFat: number | null;
  /** Resting calories from the intake body scan. */
  scanBmr: number | null;
  today: string;
  plan: DietPlan;
  meals: Meal[];
  foods: Food[];
  liveName: string | null;
}) {
  const { supabase, run, status, flush } = useSaver();
  const [plan, setPlan] = useState(initialPlan);
  const [meals, setMeals] = useState(initialMeals);
  const [day, setDay] = useState<DayType>("med");

  const foodMap = useMemo(() => new Map(foods.map((f) => [f.id, f])), [foods]);
  const byMacro = (m: Food["macro"]) => foods.filter((f) => f.macro === m);
  const dayMeals = sortMeals(meals.filter((m) => m.day_type === day));
  const totals = dayTotals(dayMeals);
  const showSugary = day === "high" || dayMeals.some((m) => m.sugary_food_id);
  const notesKey = `${day}_day_notes` as const;

  function savePlan(patch: Partial<DietPlan>) {
    setPlan((p) => ({ ...p, ...patch }));
    run(() => supabase.from("diet_plans").update(patch).eq("id", plan.id));
  }
  function saveMeal(id: string, patch: Partial<Meal>) {
    setMeals((ms) => ms.map((m) => (m.id === id ? { ...m, ...patch } : m)));
    run(() => supabase.from("diet_meals").update(patch).eq("id", id));
  }
  async function addMeal(section: Section) {
    const same = meals.filter((m) => m.day_type === day && m.section === section);
    const position = Math.max(0, ...same.map((m) => m.position)) + 1;
    const res = await run<Meal>(() =>
      supabase
        .from("diet_meals")
        .insert({ plan_id: plan.id, day_type: day, section, position, name: section === "regular" ? `Meal ${position}` : "Training meal" })
        .select(MEAL_COLUMNS)
        .single(),
    );
    if (res.ok && res.data) setMeals((ms) => [...ms, res.data as Meal]);
  }
  async function removeMeal(m: Meal) {
    if (!confirm(`Remove ${m.name} from ${day} days?`)) return;
    const res = await run(() => supabase.from("diet_meals").delete().eq("id", m.id));
    if (res.ok) setMeals((ms) => ms.filter((x) => x.id !== m.id));
  }

  const lbm = leanBodyMass(plan.body_weight, plan.est_body_fat);

  /** Puts an even split of each day type's targets into that day's meals. */
  function fillDays(targets: Partial<Record<DayType, Macros>>) {
    for (const f of spreadOverMeals(sortMeals(meals), targets))
      saveMeal(f.meal.id, { protein: f.protein, carbs: f.carbs, added_fat: f.added_fat });
  }

  return (
    <section className="rounded-2xl border border-oak-line bg-white">
      <div className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-bold">Diet plan</h2>
          <SaveStatus status={status} />
        </div>
        <VersionBar kind="diet" clientId={clientId} id={plan.id} status={initialPlan.status} liveFrom={initialPlan.live_from} liveName={liveName} flush={flush} />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="rounded-xl bg-oak-stone px-4 py-3 lg:col-span-2">
            <span className="text-sm text-oak-muted">Plan name</span>
            <Text value={plan.name} onSave={(name) => savePlan({ name: name || "Diet plan" })} className="mt-1 w-full bg-transparent text-lg font-semibold outline-none" />
          </label>
          <div className="rounded-xl bg-oak-stone px-4 py-3">
            <span className="text-sm text-oak-muted">Athlete</span>
            <p className="mt-1 text-lg font-semibold">{athlete}</p>
          </div>
          <label className="rounded-xl bg-oak-stone px-4 py-3">
            <span className="text-sm text-oak-muted">Body weight (lb)</span>
            <Text
              value={plan.body_weight?.toString() ?? ""}
              inputMode="decimal"
              onSave={(v) => savePlan({ body_weight: v.trim() ? num(v) : null })}
              className="mt-1 w-full bg-transparent text-lg font-semibold outline-none"
            />
          </label>
          <label className="rounded-xl bg-oak-stone px-4 py-3">
            <span className="text-sm text-oak-muted">Est. body fat (%)</span>
            <Text
              value={plan.est_body_fat?.toString() ?? ""}
              inputMode="decimal"
              onSave={(v) => savePlan({ est_body_fat: v.trim() ? num(v) : null })}
              className="mt-1 w-full bg-transparent text-lg font-semibold outline-none"
            />
          </label>
          <div className="rounded-xl bg-oak-sage-light/40 px-4 py-3 lg:col-start-5">
            <span className="text-sm text-oak-muted">Lean body mass (calc.)</span>
            <p className="mt-1 text-lg font-semibold">{lbm != null ? `${lbm} lb` : "—"}</p>
          </div>
        </div>

        <TargetsPanel
          clientId={clientId}
          stats={stats}
          weightLb={plan.body_weight != null ? Number(plan.body_weight) : null}
          checkInWeight={checkInWeight}
          emptyMeals={meals.every((m) => !Number(m.protein) && !Number(m.carbs) && !Number(m.added_fat))}
          bodyFat={plan.est_body_fat != null ? Number(plan.est_body_fat) : null}
          scanBodyFat={scanBodyFat}
          scanBmr={scanBmr}
          settings={plan}
          onSave={(patch) => savePlan(patch)}
          day={day}
          dayTotals={totals}
          mealCounts={{
            low: meals.filter((m) => m.day_type === "low").length,
            med: meals.filter((m) => m.day_type === "med").length,
            high: meals.filter((m) => m.day_type === "high").length,
          }}
          onFill={fillDays}
          today={today}
        />

        <div className="flex gap-2">
          {DAY_TYPES.map((d) => (
            <button
              key={d.key}
              type="button"
              onClick={() => setDay(d.key)}
              aria-pressed={d.key === day}
              className={`rounded-xl border px-4 py-2 font-semibold ${d.key === day ? "border-oak-ink bg-oak-ink text-white" : "border-oak-line bg-white hover:bg-oak-stone"}`}
            >
              {d.label} day
            </button>
          ))}
        </div>
      </div>

      <div className="grid border-t border-oak-line xl:grid-cols-[1fr_300px]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left">
            <thead className="text-xs font-semibold tracking-wide text-oak-muted uppercase">
              <tr className="border-b border-oak-line">
                <th className="px-4 py-3">{day} day · meal</th>
                <th className="w-20 px-2">Protein</th>
                <th className="w-20 px-2">Carbs</th>
                <th className="w-20 px-2">Fat (added)</th>
                <th className="px-2">Foods → portions</th>
                <th className="w-10" />
              </tr>
            </thead>
            {(["training", "regular"] as const).map((section) => {
              const rows = dayMeals.filter((m) => m.section === section);
              if (section === "training" && day === "low" && !rows.length) return null;
              return (
                <tbody key={section}>
                  <tr className="bg-oak-sage-light/30">
                    <td colSpan={6} className="px-4 py-2 font-semibold text-oak-olive">
                      {section === "training" ? "Training meals" : "Regular meals"}
                    </td>
                  </tr>
                  {rows.map((m) => (
                    <tr key={m.id} className="border-b border-oak-line align-top">
                      <td className="px-4 py-3">
                        <Text value={m.name} onSave={(name) => saveMeal(m.id, { name: name || m.name })} className={`${cell} w-full font-semibold`} />
                        {section === "training" && (
                          <Text
                            value={m.timing ?? ""}
                            placeholder="When, e.g. 1 hr before"
                            onSave={(timing) => saveMeal(m.id, { timing: timing || null })}
                            className={`${cell} mt-1 w-full text-sm`}
                          />
                        )}
                      </td>
                      {(["protein", "carbs", "added_fat"] as const).map((k) => (
                        <td key={k} className="px-2 py-3">
                          <Text
                            value={String(Number(m[k]))}
                            inputMode="decimal"
                            aria-label={`${m.name} ${k}`}
                            onSave={(v) => saveMeal(m.id, { [k]: num(v) })}
                            className={`${cell} w-full text-right`}
                          />
                        </td>
                      ))}
                      <td className="px-2 py-3">
                        <div className="grid grid-cols-2 gap-1.5 text-sm">
                          <FoodSelect label="Protein food" value={m.protein_food_id} options={byMacro("protein")} onChange={(v) => saveMeal(m.id, { protein_food_id: v })} />
                          <FoodSelect label="Carb food" value={m.carb_food_id} options={byMacro("carbs")} onChange={(v) => saveMeal(m.id, { carb_food_id: v })} />
                          {showSugary && (
                            <FoodSelect label="Sugary carbs (half the carbs)" value={m.sugary_food_id} options={byMacro("sugary_carbs")} onChange={(v) => saveMeal(m.id, { sugary_food_id: v })} />
                          )}
                          <FoodSelect label="Fat food" value={m.fat_food_id} options={byMacro("fat")} onChange={(v) => saveMeal(m.id, { fat_food_id: v })} />
                        </div>
                        <p className="mt-1.5 text-sm">{mealPortions(m, foodMap).join(", ") || <span className="text-oak-muted">Pick foods to see portions</span>}</p>
                      </td>
                      <td className="py-3 pr-3">
                        <button type="button" onClick={() => removeMeal(m)} aria-label={`Remove ${m.name}`} className="rounded-lg px-2 py-1 text-oak-muted hover:bg-oak-stone hover:text-oak-required">
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={6} className="px-4 py-2">
                      <button type="button" onClick={() => addMeal(section)} className="rounded-lg border border-dashed border-oak-line px-3 py-1.5 text-sm font-semibold text-oak-muted hover:bg-oak-stone">
                        + Add {section} meal
                      </button>
                    </td>
                  </tr>
                </tbody>
              );
            })}
            <tbody className="font-semibold">
              <tr className="border-t-2 border-oak-line">
                <td className="px-4 py-2">Grams</td>
                <td className="px-2 text-right">{totals.protein}</td>
                <td className="px-2 text-right">{totals.carbs}</td>
                <td className="px-2 text-right">{totals.fat}</td>
                <td />
                <td />
              </tr>
              <tr>
                <td className="px-4 py-2">Calories</td>
                <td className="px-2 text-right">{totals.kcal.protein.toLocaleString("en-US")}</td>
                <td className="px-2 text-right">{totals.kcal.carbs.toLocaleString("en-US")}</td>
                <td className="px-2 text-right">{totals.kcal.fat.toLocaleString("en-US")}</td>
                <td className="px-2 font-normal text-oak-muted">{totals.total.toLocaleString("en-US")} kcal total</td>
                <td />
              </tr>
              <tr>
                <td className="px-4 py-2">Split</td>
                <td className="px-2 text-right">{totals.split.protein}%</td>
                <td className="px-2 text-right">{totals.split.carbs}%</td>
                <td className="px-2 text-right">{totals.split.fat}%</td>
                <td />
                <td />
              </tr>
            </tbody>
          </table>
        </div>
        <div className="border-t border-oak-line p-5 xl:border-t-0 xl:border-l">
          <label htmlFor="day-notes" className="font-semibold">
            Notes for {day} days
          </label>
          <TextArea
            key={notesKey}
            id="day-notes"
            value={plan[notesKey] ?? ""}
            onSave={(v) => savePlan({ [notesKey]: v.trim() || null })}
            placeholder="Cardio, steps, what counts toward fat…"
            className={`${cell} mt-2 min-h-48 w-full`}
          />
          <p className="mt-2 text-sm text-oak-muted">Only added fat counts toward the fat target.</p>
        </div>
      </div>
    </section>
  );
}

function FoodSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | null;
  options: Food[];
  onChange: (id: string | null) => void;
}) {
  return (
    <label className="block">
      <span className="sr-only">{label}</span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || null)}
        title={label}
        className={`${cell} w-full ${value ? "" : "text-oak-muted"}`}
      >
        <option value="">{label}: none</option>
        {options.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** An input that keeps its own text and saves when you leave it (or press Enter). */
export function Text({
  value,
  onSave,
  ...rest
}: { value: string; onSave: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [v, setV] = useState(value);
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setV(value);
  }
  return (
    <input
      {...rest}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== value && onSave(v)}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}

export function TextArea({
  value,
  onSave,
  ...rest
}: { value: string; onSave: (v: string) => void } & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange">) {
  const [v, setV] = useState(value);
  return <textarea {...rest} value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} />;
}

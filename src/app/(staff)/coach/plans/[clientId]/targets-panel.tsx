"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ACTIVITY,
  CARB_SHIFT,
  EXPERIENCE,
  FAT_PCT_RANGE,
  GOALS,
  LIMITS,
  PROTEIN_RANGE,
  ageOn,
  calculate,
  type Experience,
  type Goal,
  type Macros,
  type Sex,
} from "@/lib/diet-calculator";
import { DAY_TYPES, type DayType } from "@/lib/plans";

/** The calculator settings stored on a diet plan (null = use the suggestion). */
export type CalcSettings = {
  goal: Goal | null;
  experience: Experience | null;
  activity_multiplier: number | null;
  calorie_adjust_pct: number | null;
  calorie_target: number | null;
  protein_per_lb: number | null;
  fat_pct: number | null;
  /** Null = the scale's number when there is a scan, else the formula. */
  resting_source: "formula" | "scale" | null;
};

/** Facts about the client, from the Intake page. */
export type ClientStats = { sex: Sex | null; birth_date: string | null; height_in: number | null };

const field = "mt-1 w-full rounded-lg border border-oak-line bg-white px-2 py-1.5 outline-none focus:border-oak-olive focus:ring-2 focus:ring-oak-olive/20";
const fmt = (n: number) => n.toLocaleString("en-US");
const feetInches = (inches: number) => `${Math.floor(inches / 12)}′${Math.round(inches % 12)}″`;
const shiftPct = Math.round(CARB_SHIFT * 100);

const TIPS = {
  goal: "Mostly lose fat: about 20% below maintenance (25% if very high body fat). Equally: eat at maintenance. Mostly build muscle: a surplus, bigger for beginners. Under-18s are never given a suggested deficit.",
  experience: `Only changes the surplus when building muscle: beginners +25%, intermediate +17%, advanced +12%. Newer lifters can put more extra food into muscle. Leave it unset for beginner.`,
  activity: `Multiplies resting calories to get maintenance. All options assume they lift 3–6 times a week. ${ACTIVITY.map((a) => `${a.label} (×${a.value}): ${a.hint}.`).join(" ")} Not set means Lightly active.`,
  calories: "Training-day calories, if you'd rather set the number yourself (for example 1800). Overrides the percentage. Clear it to go back to the suggestion.",
  adjust: `Percent above (+) or below (−) maintenance for training days, from ${LIMITS.adjustPct.min} to +${LIMITS.adjustPct.max}. For example −20 for a 20% deficit. Leave empty to use the suggestion from goal and experience. Typing a percentage clears a calorie number set in the box to the left.`,
  protein: `Grams of protein per pound of body weight. Oak's range is ${PROTEIN_RANGE.min}–${PROTEIN_RANGE.max}: about 1.0 for lean clients, 0.9 in the middle, 0.8 for higher body fat. Leave empty for the suggestion.`,
  fat: `Added fat only (oils, butter, nuts, avocado), like the meals below. Fat already in protein foods isn't counted, so total fat ends up a bit higher. Usual range ${FAT_PCT_RANGE.min}–${FAT_PCT_RANGE.max}% of calories: lower for lean or very active clients, higher for higher body fat. Leave empty for the suggestion.`,
  days: `Med (training) days get the targets. Low (off) days get ${shiftPct}% fewer carbs, High days ${shiftPct}% more. Protein and added fat stay the same every day.`,
  resting: "Smart scales estimate resting calories from their own body composition reading. It can differ from the formula by a few hundred calories; pick whichever matches how the client is actually trending.",
  fill: "Puts an even share of each day's targets (Low, Med and High) into every meal of that day, replacing what's there. Then adjust by hand, for example more carbs around training and less in the intra-workout shake.",
};

export function TargetsPanel({
  clientId,
  stats,
  weightLb: planWeight,
  checkInWeight,
  emptyMeals,
  bodyFat: planBodyFat,
  scanBodyFat,
  scanBmr,
  settings,
  onSave,
  day,
  dayTotals,
  mealCounts,
  onFill,
  today,
}: {
  clientId: string;
  stats: ClientStats;
  weightLb: number | null;
  checkInWeight: { weight: number; from: string } | null;
  /** True when no meal has any protein, carbs or fat yet. */
  emptyMeals: boolean;
  bodyFat: number | null;
  scanBodyFat: number | null;
  /** Resting calories from the intake body scan. */
  scanBmr: number | null;
  settings: CalcSettings;
  onSave: (patch: Partial<CalcSettings>) => void;
  day: DayType;
  dayTotals: { protein: number; carbs: number; fat: number; total: number };
  mealCounts: Record<DayType, number>;
  onFill: (targets: Partial<Record<DayType, Macros>>) => void;
  today: string;
}) {
  const fromCheckIn = planWeight == null && checkInWeight != null;
  const weightLb = planWeight ?? checkInWeight?.weight ?? null;
  const fatFromScan = planBodyFat == null && scanBodyFat != null;
  const bodyFat = planBodyFat ?? scanBodyFat;
  const useScale = scanBmr != null && settings.resting_source !== "formula";
  const r = calculate({
    sex: stats.sex,
    birthDate: stats.birth_date,
    heightIn: stats.height_in,
    weightLb,
    bodyFat,
    measuredBmr: useScale ? scanBmr : null,
    goal: settings.goal,
    experience: settings.experience,
    activity: settings.activity_multiplier,
    adjustPct: settings.calorie_adjust_pct,
    calorieTarget: settings.calorie_target,
    proteinPerLb: settings.protein_per_lb,
    fatPct: settings.fat_pct,
    today,
  });

  const facts = [
    stats.sex && (stats.sex === "male" ? "Male" : "Female"),
    ageOn(stats.birth_date, today) != null && `${ageOn(stats.birth_date, today)} yrs`,
    stats.height_in != null && feetInches(Number(stats.height_in)),
  ].filter(Boolean);
  const activityLabel = ACTIVITY.find((a) => a.value === r?.activity)?.label.toLowerCase() ?? "custom";
  const goalLabel = GOALS.find((g) => g.key === settings.goal)?.label.toLowerCase();
  const med = r?.days.med;
  const totalMeals = mealCounts.low + mealCounts.med + mealCounts.high;
  const fillAll = () => {
    if (!r) return;
    const ask = emptyMeals
      ? null
      : `Fill all ${totalMeals} meals (Low, Med and High days) from these targets? This replaces the protein, carbs and added fat already in them.`;
    if (!ask || confirm(ask)) onFill(r.days);
  };
  const cantFill = !r ? "Enter the client's body weight above first." : !totalMeals ? "Add meals first." : null;

  return (
    <div className="space-y-4 rounded-xl border border-oak-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold">Targets calculator</h3>
          <p className="text-sm text-oak-muted">
            {facts.length ? `${facts.join(" · ")} (from intake)` : "No sex, age or height yet."}{" "}
            <Link href={`/coach/clients/${clientId}/intake`} className="font-semibold text-oak-olive hover:underline">
              {facts.length === 3 ? "Edit" : "Add on Intake"}
            </Link>
            {fromCheckIn && ` · Using ${checkInWeight!.weight} lb from ${checkInWeight!.from}; enter a body weight above to change it.`}
            {fatFromScan && ` · Using ${scanBodyFat}% body fat from the intake body scan; enter an estimate above to change it.`}
          </p>
        </div>
        <button
          type="button"
          disabled={!!cantFill}
          title={cantFill ?? TIPS.fill}
          onClick={fillAll}
          className="rounded-xl bg-oak-olive px-4 py-2 font-semibold text-white hover:bg-oak-olive/90 disabled:opacity-50"
        >
          Fill all meals from targets
        </button>
      </div>
      {r && emptyMeals && totalMeals > 0 && (
        <p className="rounded-lg border border-oak-olive/40 bg-oak-sage-light/30 px-4 py-3 text-sm">
          <strong>The meals are empty.</strong> Press <strong>Fill all meals from targets</strong> to start from the numbers below, then
          adjust any meal by hand.
        </p>
      )}
      {cantFill && !r && (
        <p className="rounded-lg bg-oak-amber-bg px-4 py-3 text-sm text-oak-amber">
          No body weight yet: enter it in Body weight above, or add a starting weight on the client&apos;s Intake page, and the targets appear here.
        </p>
      )}

      {r && med ? (
        <div className="rounded-lg bg-oak-stone px-4 py-3 text-sm">
          <p className="font-semibold">How these targets are worked out</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5">
            <li>
              Resting calories: <strong>{fmt(r.bmr.kcal)}</strong>{" "}
              {r.bmr.measured
                ? "(measured by their smart scale, from the intake body scan)"
                : r.bmr.rough
                  ? `(rough: 10 × ${weightLb} lb, because sex, age or height is missing)`
                  : `(Mifflin–St Jeor formula from sex, age, height and ${weightLb} lb)`}
              {scanBmr != null && (
                <>
                  {" "}
                  <button
                    type="button"
                    title={TIPS.resting}
                    onClick={() => onSave({ resting_source: useScale ? "formula" : "scale" })}
                    className="font-semibold text-oak-olive hover:underline"
                  >
                    {useScale ? `Use the formula instead (${fmt(r.formula.kcal)})` : `Use the scale's ${fmt(scanBmr)} instead`}
                  </button>
                </>
              )}
            </li>
            <li>
              × {r.activity} for {activityLabel} = maintenance <strong>{fmt(r.maintenance)} kcal</strong>
            </li>
            <li>
              {settings.calorie_target != null ? (
                <>
                  Training-day target set by you: <strong>{fmt(r.calories)} kcal</strong> ({r.adjustPct > 0 ? "+" : r.adjustPct < 0 ? "−" : ""}
                  {Math.abs(r.adjustPct)}% vs maintenance)
                </>
              ) : (
                <>
                  {r.adjustPct === 0 ? "No change" : `${r.adjustPct > 0 ? "+" : "−"}${Math.abs(r.adjustPct)}%`}{" "}
                  {settings.calorie_adjust_pct != null ? "(your setting)" : goalLabel ? `for "${goalLabel}"` : "(no goal picked yet)"} =
                  training-day target <strong>{fmt(r.calories)} kcal</strong>
                </>
              )}
            </li>
            <li>
              Protein: {r.proteinPerLb} g × {weightLb} lb = <strong>{med.protein} g</strong>
            </li>
            <li>
              Added fat: {r.fatPct}% of calories ÷ 9 = <strong>{med.fat} g</strong>
            </li>
            <li>
              Carbs: the calories left ÷ 4 = <strong>{med.carbs} g</strong>
            </li>
            <li>
              Low days {shiftPct}% fewer carbs ({r.days.low.carbs} g), High days {shiftPct}% more ({r.days.high.carbs} g).
            </li>
          </ol>
          <p className="mt-1 text-oak-muted">A starting point: adjust from check-ins. Hover the ⓘ marks for what each setting does.</p>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <label className="text-sm lg:col-span-2">
          <Label tip={TIPS.goal}>Goal</Label>
          <select value={settings.goal ?? ""} onChange={(e) => onSave({ goal: (e.target.value || null) as Goal | null })} className={field}>
            <option value="">Pick a goal</option>
            {GOALS.map((g) => (
              <option key={g.key} value={g.key}>
                {g.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm lg:col-span-2">
          <Label tip={TIPS.experience}>Experience</Label>
          <select
            value={settings.experience ?? ""}
            onChange={(e) => onSave({ experience: (e.target.value || null) as Experience | null })}
            className={field}
          >
            <option value="">Not set</option>
            {EXPERIENCE.map((x) => (
              <option key={x.key} value={x.key}>
                {x.label} · {x.hint}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm lg:col-span-2">
          <Label tip={TIPS.activity}>Activity outside the gym</Label>
          <select
            value={settings.activity_multiplier ?? ""}
            onChange={(e) => onSave({ activity_multiplier: e.target.value ? Number(e.target.value) : null })}
            className={field}
          >
            <option value="">Lightly active · default</option>
            {ACTIVITY.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label} · ×{a.value}
              </option>
            ))}
          </select>
        </label>
        <Num
          label="Training-day calories (kcal)"
          tip={TIPS.calories}
          value={settings.calorie_target}
          placeholder={r && settings.calorie_target == null ? `${r.calories} from the %` : ""}
          limits={LIMITS.calorieTarget}
          onSave={(v) => onSave(v == null ? { calorie_target: null } : { calorie_target: Math.round(v), calorie_adjust_pct: null })}
        />
        <Num
          label="or % vs maintenance"
          tip={TIPS.adjust}
          value={settings.calorie_target != null ? null : settings.calorie_adjust_pct}
          placeholder={
            !r ? "" : settings.calorie_target != null ? `${r.adjustPct} from calories` : `${r.suggested.adjustPct > 0 ? "+" : ""}${r.suggested.adjustPct} suggested`
          }
          limits={LIMITS.adjustPct}
          tooBig="That looks like calories. Put it in the calories box instead."
          onSave={(v) => onSave({ calorie_adjust_pct: v == null ? null : Math.round(v), ...(v == null ? {} : { calorie_target: null }) })}
        />
        <Num
          label="Protein (g per lb)"
          tip={TIPS.protein}
          span={1}
          value={settings.protein_per_lb}
          placeholder={r ? `${r.suggested.proteinPerLb} suggested` : ""}
          limits={LIMITS.proteinPerLb}
          onSave={(v) => onSave({ protein_per_lb: v })}
        />
        <Num
          label="Added fat (%)"
          tip={TIPS.fat}
          span={1}
          value={settings.fat_pct}
          placeholder={r ? `${r.suggested.fatPct} suggested` : ""}
          limits={LIMITS.fatPct}
          onSave={(v) => onSave({ fat_pct: v == null ? null : Math.round(v) })}
        />
      </div>

      {r && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="text-xs font-semibold tracking-wide text-oak-muted uppercase">
                <tr className="border-b border-oak-line">
                  <th className="py-2 pr-2">Day</th>
                  <th className="px-2 text-right">Protein</th>
                  <th className="px-2 text-right">Carbs</th>
                  <th className="px-2 text-right">Added fat</th>
                  <th className="px-2 text-right">kcal</th>
                </tr>
              </thead>
              <tbody>
                {DAY_TYPES.map((d) => {
                  const t = r.days[d.key];
                  return (
                    <tr key={d.key} className={`border-b border-oak-line ${d.key === day ? "bg-oak-sage-light/30 font-semibold" : ""}`}>
                      <td className="py-2 pr-2">
                        {d.label}{" "}
                        <span className="font-normal text-oak-muted">
                          · {d.key === "med" ? "targets" : d.key === "low" ? `carbs −${shiftPct}%` : `carbs +${shiftPct}%`}
                        </span>
                      </td>
                      <td className="px-2 text-right">{t.protein} g</td>
                      <td className="px-2 text-right">{t.carbs} g</td>
                      <td className="px-2 text-right">{t.fat} g</td>
                      <td className="px-2 text-right">{fmt(t.kcal)}</td>
                    </tr>
                  );
                })}
                <tr>
                  <td className="py-2 pr-2 text-oak-muted">{DAY_TYPES.find((d) => d.key === day)?.label} day meals now</td>
                  <Diff now={dayTotals.protein} target={r.days[day].protein} unit=" g" />
                  <Diff now={dayTotals.carbs} target={r.days[day].carbs} unit=" g" />
                  <Diff now={dayTotals.fat} target={r.days[day].fat} unit=" g" />
                  <Diff now={dayTotals.total} target={r.days[day].kcal} unit="" />
                </tr>
              </tbody>
            </table>
          </div>
          <p className="-mt-2 text-sm text-oak-muted">{TIPS.days} The last row is what this day&apos;s meals add up to now; green is within 5% of the target.</p>

          {r.warnings.length > 0 && (
            <ul className="space-y-1 rounded-lg bg-oak-amber-bg px-3 py-2 text-sm text-oak-amber">
              {r.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!mealCounts[day]}
              onClick={() => {
                if (confirm(`Replace the protein, carbs and added fat of the ${mealCounts[day]} ${day}-day meals with an even split of its targets?`))
                  onFill({ [day]: r.days[day] });
              }}
              className="rounded-xl border border-oak-line bg-white px-4 py-2 font-semibold hover:bg-oak-stone disabled:opacity-50"
            >
              Only {day} day
            </button>
            <p className="text-sm text-oak-muted">
              Fill all (top) or only this day: splits each day evenly across its meals. Coaches can change any meal afterwards.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

/** A label with an ⓘ that shows an explanation on hover or keyboard focus. */
function Label({ tip, children }: { tip: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 text-oak-muted">
      {children}
      <span className="group relative inline-flex">
        <span
          tabIndex={0}
          role="img"
          aria-label={tip}
          className="cursor-help rounded-full text-xs font-semibold text-oak-olive outline-none focus:ring-2 focus:ring-oak-olive/30"
        >
          ⓘ
        </span>
        <span
          role="tooltip"
          className="pointer-events-none absolute top-full left-1/2 z-20 mt-1 hidden w-72 -translate-x-1/2 rounded-lg bg-oak-ink px-3 py-2 text-left text-xs font-normal tracking-normal normal-case text-white shadow-lg group-focus-within:block group-hover:block"
        >
          {tip}
        </span>
      </span>
    </span>
  );
}

function Diff({ now, target, unit }: { now: number; target: number; unit: string }) {
  const d = Math.round(now - target);
  const close = Math.abs(d) <= Math.max(5, target * 0.05);
  return (
    <td className="px-2 text-right">
      {now.toLocaleString("en-US")}
      {unit}{" "}
      <span className={close ? "text-oak-olive" : "text-oak-required"}>
        ({d > 0 ? "+" : ""}
        {d.toLocaleString("en-US")})
      </span>
    </td>
  );
}

/**
 * A number that saves on blur. Empty means "use the suggestion", shown as the
 * placeholder. Numbers the database would refuse get a message here instead.
 */
function Num({
  label,
  tip,
  value,
  placeholder,
  limits,
  tooBig,
  onSave,
  span = 2,
}: {
  label: string;
  tip: string;
  value: number | null;
  placeholder: string;
  limits: { min: number; max: number };
  /** Message for a number far above the range (a likely mix-up). */
  tooBig?: string;
  onSave: (v: number | null) => void;
  span?: 1 | 2;
}) {
  const shown = value == null ? "" : String(Number(value));
  const [v, setV] = useState(shown);
  const [last, setLast] = useState(shown);
  const [error, setError] = useState<string | null>(null);
  if (shown !== last) {
    setLast(shown);
    setV(shown);
  }
  function commit() {
    if (v === shown) return setError(null);
    if (!v.trim()) {
      setError(null);
      return onSave(null);
    }
    const n = Number(v.replace(",", "."));
    if (!Number.isFinite(n)) return setError("Enter a number.");
    if (n < limits.min || n > limits.max) {
      return setError(tooBig && Math.abs(n) > 100 ? tooBig : `Enter a number from ${limits.min} to ${limits.max}.`);
    }
    setError(null);
    onSave(n);
  }
  return (
    <label className={`text-sm ${span === 2 ? "lg:col-span-2" : ""}`}>
      <Label tip={tip}>{label}</Label>
      <input
        type="text"
        inputMode="decimal"
        value={v}
        placeholder={placeholder}
        aria-invalid={!!error}
        onChange={(e) => setV(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        className={`${field} ${error ? "border-oak-required" : ""}`}
      />
      {error && <span className="mt-1 block text-oak-required">{error}</span>}
    </label>
  );
}

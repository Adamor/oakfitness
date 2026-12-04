/**
 * Daily calorie and macro targets for a diet plan.
 *
 * Method (from The Ultimate Guide to Body Recomposition, ch. 5 and 8, with
 * Oak's protein range):
 *   1. Resting calories (BMR): measured by a smart scale when the coach uses
 *      that; else Mifflin–St Jeor from sex, weight, height, age; or roughly
 *      10 × body weight (lb) when those aren't known.
 *   2. Maintenance = BMR × activity multiplier.
 *   3. Target = maintenance ± a percentage set by goal and training experience.
 *   4. Protein: 0.8–1.0 g per lb of body weight (leaner → higher).
 *   5. Added fat: 20–35% of calories (leaner → lower). Like the meals in the
 *      builder, this counts only added fat (oils, butter, nuts…), not the fat
 *      already in protein foods, so the client's total fat ends up higher.
 *   6. Carbs: whatever calories are left.
 *   Med (training) days get these targets; Low days 20% fewer carbs, High
 *   days 20% more.
 *
 * Everything here is a starting point the coach can override.
 */

export type Sex = "male" | "female";
export type Goal = "lose_fat" | "both" | "build_muscle";
export type Experience = "beginner" | "intermediate" | "advanced";
export type BodyFatLevel = "low" | "moderate" | "high";

export const GOALS: { key: Goal; label: string }[] = [
  { key: "lose_fat", label: "Mostly lose fat" },
  { key: "both", label: "Lose fat and build muscle equally" },
  { key: "build_muscle", label: "Mostly build muscle" },
];

export const EXPERIENCE: { key: Experience; label: string; hint: string }[] = [
  { key: "beginner", label: "Beginner", hint: "0–2 years lifting" },
  { key: "intermediate", label: "Intermediate", hint: "2–5 years" },
  { key: "advanced", label: "Advanced", hint: "5+ years" },
];

/** Lifestyle on top of lifting 3–6 times a week. */
export const ACTIVITY: { value: number; label: string; hint: string }[] = [
  { value: 1.35, label: "Sedentary", hint: "Desk job, little else besides lifting (1.2–1.5)" },
  { value: 1.65, label: "Lightly active", hint: "Desk job plus daily walks (1.5–1.8)" },
  { value: 1.9, label: "Moderately active", hint: "On their feet at work, some sport (1.8–2.0)" },
  { value: 2.1, label: "Highly active", hint: "Physical job, regular hikes (2.0–2.2)" },
];

export const PROTEIN_RANGE = { min: 0.8, max: 1.0 } as const;
/** What the database accepts for each setting (beyond these the save is refused). */
export const LIMITS = {
  adjustPct: { min: -40, max: 40 },
  calorieTarget: { min: 800, max: 8000 },
  proteinPerLb: { min: 0.5, max: 1.5 },
  fatPct: { min: 10, max: 50 },
} as const;
export const FAT_PCT_RANGE = { min: 20, max: 35 } as const;
/** Low days: carbs × 0.8. High days: carbs × 1.2. */
export const CARB_SHIFT = 0.2;

export function ageOn(birthDate: string | null, today: string): number | null {
  if (!birthDate) return null;
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

export function bodyFatLevel(sex: Sex | null, bodyFat: number | null): BodyFatLevel | null {
  if (bodyFat == null) return null;
  const [low, high] = sex === "female" ? [22, 28] : [12, 18];
  return bodyFat < low ? "low" : bodyFat > high ? "high" : "moderate";
}

/** Resting calories. `rough` when sex, height or age is missing. */
export function restingCalories(p: { sex: Sex | null; weightLb: number; heightIn: number | null; age: number | null }): {
  kcal: number;
  rough: boolean;
  measured?: boolean;
} {
  if (!p.sex || p.heightIn == null || p.age == null) return { kcal: Math.round(p.weightLb * 10), rough: true };
  const kg = p.weightLb * 0.45359237;
  const cm = p.heightIn * 2.54;
  return { kcal: Math.round(10 * kg + 6.25 * cm - 5 * p.age + (p.sex === "male" ? 5 : -161)), rough: false };
}

/**
 * Suggested change from maintenance, in percent. Under-18s get no deficit:
 * growing clients should eat at least maintenance unless their coach decides
 * otherwise.
 */
export function suggestedAdjustPct(p: {
  goal: Goal | null;
  experience: Experience | null;
  sex: Sex | null;
  bodyFat: number | null;
  age: number | null;
}): number {
  const minor = p.age != null && p.age < 18;
  switch (p.goal) {
    case "lose_fat": {
      if (minor) return 0;
      const obese = p.bodyFat != null && p.bodyFat > (p.sex === "female" ? 35 : 25);
      return obese ? -25 : -20;
    }
    case "build_muscle":
      return p.experience === "advanced" ? 12 : p.experience === "intermediate" ? 17 : 25;
    default:
      return 0;
  }
}

export function suggestedProteinPerLb(level: BodyFatLevel | null) {
  return level === "low" ? 1.0 : level === "high" ? 0.8 : 0.9;
}

export function suggestedFatPct(level: BodyFatLevel | null) {
  return level === "low" ? 25 : level === "high" ? 35 : 30;
}

export type Macros = { protein: number; carbs: number; fat: number; kcal: number };

export function macrosFor(p: { calories: number; weightLb: number; proteinPerLb: number; fatPct: number }): Macros {
  const protein = Math.round(p.weightLb * p.proteinPerLb);
  const fat = Math.round((p.calories * p.fatPct) / 100 / 9);
  const carbs = Math.max(0, Math.round((p.calories - protein * 4 - fat * 9) / 4));
  return { protein, carbs, fat, kcal: protein * 4 + carbs * 4 + fat * 9 };
}

/** Med day = the targets; Low and High move carbs by CARB_SHIFT. */
export function dayTargets(base: Macros): Record<"low" | "med" | "high", Macros> {
  const shift = (factor: number): Macros => {
    const carbs = Math.round(base.carbs * factor);
    return { ...base, carbs, kcal: base.protein * 4 + carbs * 4 + base.fat * 9 };
  };
  return { low: shift(1 - CARB_SHIFT), med: base, high: shift(1 + CARB_SHIFT) };
}

/** Splits a day's grams evenly across n meals, whole grams, remainder on the first meals. */
export function splitEvenly(total: number, n: number): number[] {
  if (n <= 0) return [];
  const each = Math.floor(total / n);
  const extra = Math.round(total - each * n);
  return Array.from({ length: n }, (_, i) => each + (i < extra ? 1 : 0));
}

export type CalcInputs = {
  sex: Sex | null;
  birthDate: string | null;
  heightIn: number | null;
  weightLb: number | null;
  bodyFat: number | null;
  /** Resting calories measured by a smart scale; used instead of the formula when given. */
  measuredBmr?: number | null;
  goal: Goal | null;
  experience: Experience | null;
  activity: number | null;
  adjustPct: number | null;
  /** Training-day calories set directly; wins over adjustPct. */
  calorieTarget: number | null;
  proteinPerLb: number | null;
  fatPct: number | null;
  today: string;
};

/** Everything the panel shows. Null when there's no body weight to work from. */
export function calculate(i: CalcInputs) {
  if (!i.weightLb) return null;
  const age = ageOn(i.birthDate, i.today);
  const level = bodyFatLevel(i.sex, i.bodyFat);
  const formula = restingCalories({ sex: i.sex, weightLb: i.weightLb, heightIn: i.heightIn, age });
  const bmr = i.measuredBmr ? { kcal: Math.round(i.measuredBmr), rough: false, measured: true } : formula;
  const activity = i.activity ?? ACTIVITY[1].value;
  const maintenance = Math.round(bmr.kcal * activity);
  const suggested = {
    adjustPct: suggestedAdjustPct({ goal: i.goal, experience: i.experience, sex: i.sex, bodyFat: i.bodyFat, age }),
    proteinPerLb: suggestedProteinPerLb(level),
    fatPct: suggestedFatPct(level),
  };
  const calories = i.calorieTarget ?? Math.round(maintenance * (1 + (i.adjustPct ?? suggested.adjustPct) / 100));
  const adjustPct = i.calorieTarget != null ? Math.round((i.calorieTarget / maintenance - 1) * 100) : (i.adjustPct ?? suggested.adjustPct);
  const proteinPerLb = i.proteinPerLb ?? suggested.proteinPerLb;
  const fatPct = i.fatPct ?? suggested.fatPct;
  const base = macrosFor({ calories, weightLb: i.weightLb, proteinPerLb, fatPct });

  const warnings: string[] = [];
  if (bmr.rough) warnings.push("Rough estimate: add sex, date of birth and height on the Intake page for a better one.");
  if (age != null && age < 18)
    warnings.push("Under 18: this formula is made for adults, and the calculator won't suggest a deficit. Treat the numbers as a starting point.");
  if (adjustPct < 0 && age != null && age < 18) warnings.push("You've set a deficit for a client under 18.");
  if (proteinPerLb < PROTEIN_RANGE.min || proteinPerLb > PROTEIN_RANGE.max)
    warnings.push(`Protein is outside Oak's ${PROTEIN_RANGE.min}–${PROTEIN_RANGE.max} g/lb range.`);
  if (fatPct < FAT_PCT_RANGE.min)
    warnings.push(`Added fat is under ${FAT_PCT_RANGE.min}% of calories. Check that protein foods bring enough fat for hormones and vitamins.`);
  if (fatPct > FAT_PCT_RANGE.max) warnings.push(`Added fat is above the usual ${FAT_PCT_RANGE.max}% of calories.`);
  if (base.carbs === 0) warnings.push("Protein and added fat use up all the calories, so there are no carbs left.");

  return {
    age,
    level,
    bmr,
    formula,
    activity,
    maintenance,
    calories,
    adjustPct,
    proteinPerLb,
    fatPct,
    suggested,
    days: dayTargets(base),
    warnings,
  };
}

/**
 * Macros for each meal: each day type's targets split evenly across that
 * day's meals (in the order given). Meals of a day type with no target are left out.
 */
export function spreadOverMeals<M extends { day_type: "low" | "med" | "high" }>(
  meals: M[],
  targets: Partial<Record<"low" | "med" | "high", Macros>>,
): { meal: M; protein: number; carbs: number; added_fat: number }[] {
  return (Object.entries(targets) as ["low" | "med" | "high", Macros][]).flatMap(([day, t]) => {
    const list = meals.filter((m) => m.day_type === day);
    const protein = splitEvenly(t.protein, list.length);
    const carbs = splitEvenly(t.carbs, list.length);
    const fat = splitEvenly(t.fat, list.length);
    return list.map((meal, i) => ({ meal, protein: protein[i], carbs: carbs[i], added_fat: fat[i] }));
  });
}

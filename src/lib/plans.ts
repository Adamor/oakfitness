/**
 * Diet plan math shared by the Plan builder, My plan and (later) the Excel
 * export. Same formulas as the template's Diet Plan and Meal Examples tabs.
 */

export type DayType = "low" | "med" | "high";
export type Section = "training" | "regular";

export const DAY_TYPES: { key: DayType; label: string; hint: string }[] = [
  { key: "low", label: "Low", hint: "Off days" },
  { key: "med", label: "Med", hint: "Training days" },
  { key: "high", label: "High", hint: "1 leg day" },
];

export type Food = {
  id: string;
  name: string;
  macro: "protein" | "carbs" | "sugary_carbs" | "fat";
  grams_per_100g: number | null;
  grams_per_tbsp: number | null;
};

export type Meal = {
  id: string;
  day_type: DayType;
  section: Section;
  name: string;
  position: number;
  protein: number;
  carbs: number;
  added_fat: number;
  timing: string | null;
  example_foods: string | null;
  protein_food_id: string | null;
  carb_food_id: string | null;
  sugary_food_id: string | null;
  fat_food_id: string | null;
};

export const MEAL_COLUMNS =
  "id, day_type, section, name, position, protein, carbs, added_fat, timing, example_foods, protein_food_id, carb_food_id, sugary_food_id, fat_food_id";
export const FOOD_COLUMNS = "id, name, macro, grams_per_100g, grams_per_tbsp";

/** How much of a food covers `target` grams of its macro. */
export function portion(target: number, food: Food): { amount: number; unit: "g" | "tbsp" } | null {
  if (food.grams_per_tbsp) return { amount: Math.round((target / Number(food.grams_per_tbsp)) * 100) / 100, unit: "tbsp" };
  if (food.grams_per_100g) return { amount: Math.round((target * 100) / Number(food.grams_per_100g)), unit: "g" };
  return null;
}

/** "Chicken breast (cooked)" → "chicken breast"; "Natural PB" → "natural PB". */
export function foodLabel(name: string) {
  const n = name.replace(/\s*\(cooked\)$/i, "");
  return /^[A-Z][a-z]/.test(n) ? n[0].toLowerCase() + n.slice(1) : n;
}

const FRACTIONS: Record<string, string> = { "0.25": "¼", "0.5": "½", "0.75": "¾" };
function formatAmount(amount: number, unit: "g" | "tbsp") {
  if (unit === "g") return `${amount}g`;
  const whole = Math.floor(amount);
  const frac = FRACTIONS[String(Math.round((amount - whole) * 100) / 100)];
  if (frac) return `${whole || ""}${frac} tbsp`;
  return `${amount} tbsp`;
}

/** The portions that hit a meal's targets, e.g. ["179g chicken breast", "357g white rice"]. */
export function mealPortions(meal: Meal, foods: Map<string, Food>): string[] {
  const out: string[] = [];
  const add = (target: number, foodId: string | null) => {
    const food = foodId ? foods.get(foodId) : undefined;
    if (!food || !(target > 0)) return;
    const p = portion(target, food);
    if (p) out.push(`${formatAmount(p.amount, p.unit)} ${foodLabel(food.name)}`);
  };
  add(Number(meal.protein), meal.protein_food_id);
  // With a sugary food (high days), carbs are split half and half.
  const sugary = meal.sugary_food_id ? foods.get(meal.sugary_food_id) : undefined;
  add(sugary ? Number(meal.carbs) / 2 : Number(meal.carbs), meal.carb_food_id);
  if (sugary) add(Number(meal.carbs) / 2, meal.sugary_food_id);
  add(Number(meal.added_fat), meal.fat_food_id);

  if (out.length) return out;
  if (/intra/i.test(meal.name)) {
    return [
      ...(Number(meal.protein) > 0 ? [`${Number(meal.protein)}g EAAs`] : []),
      ...(Number(meal.carbs) > 0 ? [`${Number(meal.carbs)}g carb drink`] : []),
    ];
  }
  return meal.example_foods ? [meal.example_foods] : [];
}

export function dayTotals(meals: Pick<Meal, "protein" | "carbs" | "added_fat">[]) {
  const protein = meals.reduce((s, m) => s + Number(m.protein), 0);
  const carbs = meals.reduce((s, m) => s + Number(m.carbs), 0);
  const fat = meals.reduce((s, m) => s + Number(m.added_fat), 0);
  const kcal = { protein: protein * 4, carbs: carbs * 4, fat: fat * 9 };
  const total = kcal.protein + kcal.carbs + kcal.fat;
  const pct = (x: number) => (total ? Math.round((x / total) * 100) : 0);
  return { protein, carbs, fat, kcal, total, split: { protein: pct(kcal.protein), carbs: pct(kcal.carbs), fat: pct(kcal.fat) } };
}

export const leanBodyMass = (weight: number | null, bodyFat: number | null) =>
  weight != null && bodyFat != null ? Math.round(Number(weight) * (1 - Number(bodyFat) / 100) * 10) / 10 : null;

export const sortMeals = (meals: Meal[]) =>
  [...meals].sort((a, b) =>
    a.section === b.section ? a.position - b.position : a.section === "training" ? -1 : 1,
  );

/** Program weeks start on the program's live-from date. */
export function weekDate(liveFrom: string | null, week: number) {
  if (!liveFrom) return null;
  const d = new Date(`${liveFrom}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + (week - 1) * 7);
  return d;
}

export function currentProgramWeek(liveFrom: string | null, weeks: number, today: string) {
  if (!liveFrom) return 1;
  const days = (Date.parse(today) - Date.parse(liveFrom)) / 86_400_000;
  return Math.min(weeks, Math.max(1, Math.floor(days / 7) + 1));
}

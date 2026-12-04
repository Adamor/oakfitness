/**
 * The intake assessment's tests, named as on the template's Overview tab.
 * intake_assessments.mobility_results and five_rep_maxes are keyed by these
 * names; the Excel export writes each result under its label.
 */
export const MOBILITY_TESTS = {
  passive: ["Shoulder Flexion", "Scratch Test", "Squat", "Ankle Mobility", "Hinge", "90/90"],
  active: ["Forward/Reverse Lunge", "Bear Plank Hold", "Windmill", "Side Plank", "VO2 Sub Max"],
} as const;

export const FIVE_REP_MAX_LIFTS = ["Squat", "Deadlift", "Bench", "OH Press", "Pull (up/down)"] as const;

/**
 * Body scan results from a smart scale (e.g. Hume Pod), grouped as the Hume
 * app shows them. intake_assessments.body_scan is keyed by `key`. All optional:
 * many clients don't have a scale.
 */
export type ScanMetric = { key: string; label: string; unit: string; max: number };
export const BODY_SCAN: { group: string; metrics: ScanMetric[] }[] = [
  {
    group: "Body composition",
    metrics: [
      { key: "weight", label: "Weight", unit: "lb", max: 700 },
      { key: "bmi", label: "BMI", unit: "", max: 100 },
      { key: "body_fat_pct", label: "Body fat", unit: "%", max: 80 },
      { key: "body_fat_mass", label: "Body fat mass", unit: "lb", max: 500 },
      { key: "lean_mass", label: "Lean mass", unit: "lb", max: 500 },
      { key: "lean_mass_pct", label: "Lean mass", unit: "%", max: 100 },
    ],
  },
  {
    group: "Fat distribution",
    metrics: [
      { key: "subcutaneous_fat_mass", label: "Subcutaneous fat mass", unit: "lb", max: 500 },
      { key: "subcutaneous_fat_pct", label: "Subcutaneous fat", unit: "%", max: 80 },
      { key: "visceral_fat_index", label: "Visceral fat index", unit: "", max: 60 },
      { key: "ag_ratio", label: "A/G ratio", unit: "%", max: 300 },
      { key: "android_fat_mass", label: "Android region fat mass", unit: "lb", max: 200 },
      { key: "gynoid_fat_mass", label: "Gynoid region fat mass", unit: "lb", max: 200 },
    ],
  },
  {
    group: "Muscle and skeleton",
    metrics: [
      { key: "skeletal_muscle_mass", label: "Skeletal muscle mass", unit: "lb", max: 400 },
      { key: "skeletal_mass", label: "Skeletal mass", unit: "lb", max: 100 },
      { key: "bone_mineral_content", label: "Bone mineral content", unit: "lb", max: 50 },
    ],
  },
  {
    group: "Hydration and minerals",
    metrics: [
      { key: "body_water_pct", label: "Body water", unit: "%", max: 100 },
      { key: "extracellular_water", label: "Extracellular water", unit: "lb", max: 300 },
      { key: "intracellular_water", label: "Intracellular water", unit: "lb", max: 300 },
      { key: "mineral_mass", label: "Mineral mass", unit: "lb", max: 50 },
    ],
  },
  {
    group: "Metabolic",
    metrics: [
      { key: "bmr", label: "Basal metabolic rate", unit: "kcal", max: 6000 },
      { key: "metabolic_age", label: "Metabolic age", unit: "yrs", max: 120 },
      { key: "heart_rate", label: "Heart rate", unit: "bpm", max: 250 },
      { key: "body_cell_mass", label: "Body cell mass", unit: "lb", max: 400 },
    ],
  },
];
export const SCAN_METRICS = BODY_SCAN.flatMap((g) => g.metrics);

export function scanLabel(m: ScanMetric) {
  return m.unit ? `${m.label} (${m.unit})` : m.label;
}

/** A short line for the Excel Overview, e.g. "Weight 229.7 lb · Body fat 18.7% · …". */
export function scanSummary(scan: Record<string, number> | null | undefined): string | null {
  if (!scan) return null;
  const keys = ["weight", "body_fat_pct", "lean_mass", "skeletal_muscle_mass", "visceral_fat_index", "body_water_pct", "bmr"];
  const parts = keys.flatMap((k) => {
    const m = SCAN_METRICS.find((x) => x.key === k)!;
    const v = scan[k];
    if (v == null) return [];
    const unit = m.unit === "%" ? "%" : m.unit ? ` ${m.unit}` : "";
    return [`${m.label} ${v}${unit}`];
  });
  return parts.length ? `Body scan: ${parts.join(" · ")}` : null;
}

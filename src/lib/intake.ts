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

import { TZ } from "./week";

/** Dates and weights shown the same way on every screen. Oak is on US Eastern time. */
export function formatSentAt(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    timeZone: TZ,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** "Sun 8:12 am", for this week's queue. */
export function formatShortSentAt(iso: string) {
  return new Date(iso)
    .toLocaleString("en-US", { timeZone: TZ, weekday: "short", hour: "numeric", minute: "2-digit" })
    .replace("AM", "am")
    .replace("PM", "pm");
}

export function weightChange(current: number | null, previous: number | null) {
  if (current == null || previous == null) return null;
  return Math.round((Number(current) - Number(previous)) * 10) / 10;
}

export function formatChange(current: number | null, previous: number | null) {
  const d = weightChange(current, previous);
  if (d == null) return null;
  return `${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.abs(d).toFixed(1)} lb`;
}

/** Dates and weights shown the same way on every screen. Oak is on US Eastern time. */
const TZ = "America/New_York";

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

export function formatChange(current: number | null, previous: number | null) {
  if (current == null || previous == null) return null;
  const d = Math.round((Number(current) - Number(previous)) * 10) / 10;
  return `${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.abs(d).toFixed(1)} lb`;
}

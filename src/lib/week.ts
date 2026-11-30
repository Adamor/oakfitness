/**
 * Check-in weeks. Oak runs on US Eastern time; a check-in week runs Monday
 * to Sunday, and check-ins are due Sunday.
 */
export const TZ = "America/New_York";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function easternParts(d: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return { y: +get("year"), m: +get("month"), d: +get("day"), weekday: get("weekday") };
}

/** Eastern time's offset from UTC at this moment, in ms (e.g. -5h in winter). */
function easternOffsetMs(d: Date) {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "longOffset" })
    .formatToParts(d)
    .find((p) => p.type === "timeZoneName")!.value; // "GMT-05:00"
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(name);
  if (!m) return 0;
  return (m[1] === "-" ? -1 : 1) * (+m[2] * 60 + +m[3]) * 60_000;
}

/** Today's date in Eastern time, as YYYY-MM-DD. */
export function easternDate(now = new Date()) {
  const { y, m, d } = easternParts(now);
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Monday 00:00 Eastern of the current check-in week. */
export function startOfCheckInWeek(now = new Date()) {
  const { y, m, d, weekday } = easternParts(now);
  const midnightAsUtc = Date.UTC(y, m - 1, d - DAYS.indexOf(weekday));
  // Sunday evening and Monday midnight always share an offset (DST switches at 2am Sunday).
  return new Date(midnightAsUtc - easternOffsetMs(new Date(midnightAsUtc)));
}

/** True on Sunday, Eastern time. */
export function isDueToday(now = new Date()) {
  return easternParts(now).weekday === "Sun";
}

/**
 * The week number for a new check-in: weeks since the client's start date
 * (week 1 is the first week), and always after their last check-in.
 */
export function nextWeekNumber(startDate: string | null, lastWeek: number | null, now = new Date()) {
  let fromStart = 0;
  if (startDate) {
    const days = (Date.parse(easternDate(now)) - Date.parse(startDate)) / 86_400_000;
    fromStart = Math.floor(days / 7) + 1;
  }
  return Math.max(1, fromStart, (lastWeek ?? 0) + 1);
}

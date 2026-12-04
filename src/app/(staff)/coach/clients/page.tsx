import type { Metadata } from "next";
import Link from "next/link";
import { StaffPageTitle } from "@/components/staff-page";
import { coachNames } from "@/lib/coaches";
import { formatSentAt } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { startOfCheckInWeek } from "@/lib/week";

export const metadata: Metadata = { title: "Clients" };

type Row = {
  id: string;
  status: "active" | "paused";
  diet_enabled: boolean;
  client_type: "online" | "in_gym";
  profile: { full_name: string | null; email: string; coach_id: string | null; assistant_coach_id: string | null } | null;
  check_ins: { week: number; sent_at: string; reviewed_at: string | null }[];
};

export default async function CoachClientsPage() {
  const supabase = await createClient();
  // Row-level security: coaches get their own clients, admins get everyone.
  const { data, error } = await supabase
    .from("clients")
    .select("id, status, diet_enabled, client_type, profile:profiles!clients_id_fkey(full_name, email, coach_id, assistant_coach_id), check_ins(week, sent_at, reviewed_at)")
    .returns<Row[]>();
  if (error) console.error("clients list:", error.message);
  const coaches = await coachNames(supabase, (data ?? []).flatMap((c) => [c.profile?.coach_id, c.profile?.assistant_coach_id]));
  const weekStart = startOfCheckInWeek();

  const rows = (data ?? []).map((c) => {
    const last = [...c.check_ins].sort((a, b) => b.week - a.week)[0];
    const inThisWeek = c.check_ins.some((ci) => new Date(ci.sent_at) >= weekStart);
    // Weeks in a row without a check-in, counting back from last week. Weeks
    // before the client's first check-in don't count.
    const sent = c.check_ins.map((ci) => new Date(ci.sent_at).getTime());
    const first = sent.length ? Math.min(...sent) : null;
    let missed = 0;
    for (let w = 1; first != null && w <= 8; w++) {
      const from = weekStart.getTime() - w * 7 * 86_400_000;
      const to = from + 7 * 86_400_000;
      if (to <= first || sent.some((t) => t >= from && t < to)) break;
      missed++;
    }
    return { ...c, last, inThisWeek, missed, name: c.profile?.full_name ?? c.profile?.email ?? "Client" };
  });
  const active = rows.filter((r) => r.status === "active");
  const missing = active.filter((r) => !r.inThisWeek);
  const sorted = [...rows].sort(
    (a, b) =>
      Number(a.status === "paused") - Number(b.status === "paused") ||
      Number(a.inThisWeek) - Number(b.inThisWeek) ||
      a.name.localeCompare(b.name),
  );

  return (
    <>
      <StaffPageTitle
        title="Clients"
        subtitle={`${active.length} active · ${missing.length} not checked in this week`}
      />
      {error ? (
        <p className="rounded-2xl border border-oak-line bg-white p-6 text-oak-required">Couldn&apos;t load clients: {error.message}</p>
      ) : !rows.length ? (
        <p className="rounded-2xl border border-oak-line bg-white p-6 text-oak-muted">No clients assigned yet.</p>
      ) : (
        <ul className="divide-y divide-oak-line overflow-hidden rounded-2xl border border-oak-line bg-white">
          {sorted.map((c) => (
            <li key={c.id}>
              <Link href={`/coach/clients/${c.id}`} className="grid gap-1 px-5 py-4 hover:bg-oak-stone sm:grid-cols-[1.2fr_1fr_auto] sm:items-center">
                <span>
                  <span className="block font-semibold">{c.name}</span>
                  <span className="text-sm text-oak-muted">
                    Coach {coaches.get(c.profile?.coach_id ?? "")?.split(" ")[0] ?? "not assigned"}
                    {c.profile?.assistant_coach_id && ` + ${coaches.get(c.profile.assistant_coach_id)?.split(" ")[0] ?? "assistant"}`}
                    {c.client_type === "in_gym" ? " · in the gym" : !c.diet_enabled ? " · programming only" : ""}
                  </span>
                </span>
                <span className="text-sm text-oak-muted">
                  {c.last ? `Last check-in: week ${c.last.week}, ${formatSentAt(c.last.sent_at)}` : "No check-ins yet"}
                </span>
                <span className="flex flex-wrap gap-1.5 sm:justify-end">
                  {c.status === "paused" ? (
                    <Badge cls="bg-oak-line text-oak-muted">Paused</Badge>
                  ) : c.inThisWeek ? (
                    <Badge cls="bg-oak-sage-light/60 text-oak-ink">In this week</Badge>
                  ) : (
                    <Badge cls="bg-oak-amber-bg text-oak-amber">Not in yet</Badge>
                  )}
                  {c.status === "active" && c.missed > 0 && (
                    <Badge cls="bg-oak-required/10 text-oak-required">
                      Missed {c.missed} week{c.missed > 1 ? "s" : ""}
                    </Badge>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Badge({ cls, children }: { cls: string; children: React.ReactNode }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-sm font-semibold whitespace-nowrap ${cls}`}>{children}</span>;
}

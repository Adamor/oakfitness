import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StaffPageTitle } from "@/components/staff-page";
import { createClient } from "@/lib/supabase/server";
import { coachNames } from "@/lib/coaches";
import { formatChange, formatSentAt } from "@/lib/format";

export const metadata: Metadata = { title: "Client" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Client = {
  id: string;
  status: string;
  start_date: string | null;
  initial_goals: string | null;
  injuries: string | null;
  profile: { full_name: string | null; email: string; coach_id: string | null; assistant_coach_id: string | null } | null;
  check_ins: {
    id: string;
    week: number;
    sent_at: string;
    current_weight: number | null;
    previous_weight: number | null;
    reviewed_at: string | null;
  }[];
};

export default async function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  // Row-level security: another coach's client comes back as nothing.
  const { data: c, error } = await supabase
    .from("clients")
    .select(
      "id, status, start_date, initial_goals, injuries, profile:profiles!clients_id_fkey(full_name, email, coach_id, assistant_coach_id), check_ins(id, week, sent_at, current_weight, previous_weight, reviewed_at)",
    )
    .eq("id", id)
    .returns<Client[]>()
    .maybeSingle();
  if (error) console.error("client detail:", error.message);
  if (!c) notFound();
  const coaches = await coachNames(supabase, [c.profile?.coach_id, c.profile?.assistant_coach_id]);
  const assistant = coaches.get(c.profile?.assistant_coach_id ?? "");

  const checkIns = [...c.check_ins].sort((a, b) => b.week - a.week);

  return (
    <>
      <StaffPageTitle
        title={c.profile?.full_name ?? c.profile?.email ?? "Client"}
        subtitle={`Coach ${coaches.get(c.profile?.coach_id ?? "") ?? "not assigned"}${assistant ? ` · assistant ${assistant}` : ""} · ${c.status}`}
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <dl className="divide-y divide-oak-line self-start rounded-2xl border border-oak-line bg-white">
          {(
            [
              ["Email", c.profile?.email],
              ["Start date", c.start_date],
              ["Initial goals", c.initial_goals],
              ["Injuries", c.injuries],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="px-5 py-3">
              <dt className="text-sm font-semibold text-oak-muted">{label}</dt>
              <dd className="mt-0.5">{value || "—"}</dd>
            </div>
          ))}
        </dl>
        <section className="overflow-hidden rounded-2xl border border-oak-line bg-white">
          <h2 className="px-5 pt-4 pb-2 font-semibold">Check-ins</h2>
          {!checkIns.length ? (
            <p className="px-5 pb-4 text-oak-muted">None yet.</p>
          ) : (
            <ul className="divide-y divide-oak-line border-t border-oak-line">
              {checkIns.map((ci) => (
                <li key={ci.id}>
                  <Link href={`/coach/check-ins?tab=${ci.reviewed_at ? "reviewed" : "review"}&id=${ci.id}`} className="flex justify-between px-5 py-3 hover:bg-oak-stone">
                  <span>
                    <span className="block font-semibold">Week {ci.week}</span>
                    <span className="text-sm text-oak-muted">{formatSentAt(ci.sent_at)}</span>
                  </span>
                  <span className="text-right">
                    <span className="block">
                      {ci.current_weight ?? "—"} lb{" "}
                      <span className="text-oak-muted">{formatChange(ci.current_weight, ci.previous_weight)}</span>
                    </span>
                    <span className="text-sm text-oak-muted">{ci.reviewed_at ? "Reviewed" : "To review"}</span>
                  </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <div className="mt-6 flex gap-6">
        <Link href={`/coach/clients/${c.id}/intake`} className="font-semibold text-oak-olive underline">
          Intake and goals
        </Link>
        <Link href={`/coach/plans/${c.id}`} className="font-semibold text-oak-olive underline">
          Diet and program
        </Link>
        <a href={`/export/${c.id}`} download className="font-semibold text-oak-olive underline">
          Export to Excel
        </a>
        <Link href="/coach/clients" className="font-semibold text-oak-olive underline">
          All clients
        </Link>
      </div>
    </>
  );
}

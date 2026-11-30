import type { Metadata } from "next";
import Link from "next/link";
import { StaffPageTitle } from "@/components/staff-page";
import { createClient } from "@/lib/supabase/server";
import { formatSentAt } from "@/lib/format";

export const metadata: Metadata = { title: "Clients" };

type Row = {
  id: string;
  status: string;
  profile: { full_name: string | null; email: string; coach: { full_name: string | null } | null } | null;
  check_ins: { week: number; sent_at: string }[];
};

export default async function CoachClientsPage() {
  const supabase = await createClient();
  // Row-level security: coaches get their own clients, admins get everyone.
  const { data } = await supabase
    .from("clients")
    .select(
      "id, status, profile:profiles!clients_id_fkey(full_name, email, coach:profiles!profiles_coach_id_fkey(full_name)), check_ins(week, sent_at)",
    )
    .returns<Row[]>();

  const clients = (data ?? []).sort((a, b) =>
    (a.profile?.full_name ?? "").localeCompare(b.profile?.full_name ?? ""),
  );

  return (
    <>
      <StaffPageTitle title="Clients" subtitle="The full Clients screen comes in Step 7." />
      {!clients.length ? (
        <p className="rounded-2xl border border-oak-line bg-white p-6 text-oak-muted">No clients assigned yet.</p>
      ) : (
        <ul className="divide-y divide-oak-line overflow-hidden rounded-2xl border border-oak-line bg-white">
          {clients.map((c) => {
            const last = [...c.check_ins].sort((a, b) => b.week - a.week)[0];
            return (
              <li key={c.id}>
                <Link href={`/coach/clients/${c.id}`} className="flex items-center justify-between px-5 py-4 hover:bg-oak-stone">
                  <span>
                    <span className="block font-semibold">{c.profile?.full_name ?? c.profile?.email}</span>
                    <span className="text-sm text-oak-muted">
                      Coach {c.profile?.coach?.full_name ?? "not assigned"}
                      {c.status === "paused" && " · paused"}
                    </span>
                  </span>
                  <span className="text-right text-sm text-oak-muted">
                    {last ? `Week ${last.week} · ${formatSentAt(last.sent_at)}` : "No check-ins yet"}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

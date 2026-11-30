import type { Metadata } from "next";
import Link from "next/link";
import { StaffPageTitle } from "@/components/staff-page";
import { coachNames } from "@/lib/coaches";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Plans" };

type Row = {
  id: string;
  status: string;
  diet_enabled: boolean;
  profile: { full_name: string | null; email: string; coach_id: string | null } | null;
  diet_plans: { name: string; status: string }[];
  programs: { name: string; status: string }[];
};

function summary(rows: { name: string; status: string }[]) {
  const live = rows.find((r) => r.status === "live");
  const draft = rows.find((r) => r.status === "draft");
  if (!live && !draft) return { text: "None yet", tone: "text-oak-muted" };
  return {
    text: [live && `Live: ${live.name}`, draft && "draft in progress"].filter(Boolean).join(" · "),
    tone: live ? "" : "text-oak-amber",
  };
}

export default async function PlansPage() {
  const supabase = await createClient();
  // Row-level security: coaches get their own clients, admins get everyone.
  const { data, error } = await supabase
    .from("clients")
    .select("id, status, diet_enabled, profile:profiles!clients_id_fkey(full_name, email, coach_id), diet_plans(name, status), programs(name, status)")
    .returns<Row[]>();
  if (error) console.error("plans list:", error.message);
  const coaches = await coachNames(supabase, (data ?? []).map((c) => c.profile?.coach_id));
  const rows = (data ?? []).sort((a, b) => (a.profile?.full_name ?? "").localeCompare(b.profile?.full_name ?? ""));

  return (
    <>
      <StaffPageTitle title="Plans" subtitle="Diet plans and programs, by client" />
      {error ? (
        <p className="rounded-2xl border border-oak-line bg-white p-6 text-oak-required">Couldn&apos;t load plans: {error.message}</p>
      ) : (
        <ul className="divide-y divide-oak-line overflow-hidden rounded-2xl border border-oak-line bg-white">
          {rows.map((c) => {
            const d = c.diet_enabled ? summary(c.diet_plans) : { text: "Off: programming only", tone: "text-oak-muted" };
            const p = summary(c.programs);
            return (
              <li key={c.id}>
                <Link href={`/coach/plans/${c.id}`} className="grid gap-1 px-5 py-4 hover:bg-oak-stone sm:grid-cols-[1fr_1fr_1fr]">
                  <span>
                    <span className="block font-semibold">{c.profile?.full_name ?? c.profile?.email}</span>
                    <span className="text-sm text-oak-muted">Coach {coaches.get(c.profile?.coach_id ?? "")?.split(" ")[0] ?? "not assigned"}</span>
                  </span>
                  <span className={`text-sm ${d.tone}`}>
                    <span className="block text-xs font-semibold tracking-wide text-oak-muted uppercase">Diet</span>
                    {d.text}
                  </span>
                  <span className={`text-sm ${p.tone}`}>
                    <span className="block text-xs font-semibold tracking-wide text-oak-muted uppercase">Program</span>
                    {p.text}
                  </span>
                </Link>
              </li>
            );
          })}
          {!rows.length && <li className="px-5 py-4 text-oak-muted">No clients assigned yet.</li>}
        </ul>
      )}
    </>
  );
}

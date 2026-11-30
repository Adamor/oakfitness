import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClientHeader } from "@/components/client-header";
import { createClient } from "@/lib/supabase/server";
import { formatSentAt } from "@/lib/format";

export const metadata: Metadata = { title: "Check-in" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CheckInDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  // Row-level security: another client's check-in comes back as nothing.
  const { data: c } = await supabase.from("check_ins").select("*").eq("id", id).maybeSingle();
  if (!c) notFound();

  const rows: [string, string | null][] = [
    ["Current weight", c.current_weight != null ? `${c.current_weight} lb` : null],
    ["Last week", c.previous_weight != null ? `${c.previous_weight} lb` : null],
    ["Current goals", c.current_goals],
    ["Changes to goals", c.goal_changes],
    ["Strength and energy", c.strength_energy],
    ["Supplements", c.supplements],
    ["Deviations", c.has_deviations ? c.deviations || "Yes" : "None"],
    ["Additional info", c.additional_info],
  ];

  return (
    <>
      <ClientHeader title={`Week ${c.week} check-in`} subtitle={`Sent ${formatSentAt(c.sent_at)}`} />
      <main className="mx-auto max-w-xl space-y-4 px-4 py-5">
        <dl className="divide-y divide-oak-line rounded-2xl border border-oak-line bg-white">
          {rows.map(([label, value]) => (
            <div key={label} className="px-5 py-3">
              <dt className="text-sm font-semibold text-oak-muted">{label}</dt>
              <dd className="mt-0.5">{value || "—"}</dd>
            </div>
          ))}
        </dl>
        <section className="rounded-2xl border border-oak-line bg-white px-5 py-4">
          <h2 className="font-semibold">Coach reply</h2>
          <p className="mt-1 text-oak-muted">{c.coach_reply || "Not replied yet."}</p>
        </section>
        <Link href="/history" className="inline-block font-semibold text-oak-olive underline">
          Back to history
        </Link>
      </main>
    </>
  );
}

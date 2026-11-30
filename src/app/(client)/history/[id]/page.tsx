import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClientHeader } from "@/components/client-header";
import { createClient } from "@/lib/supabase/server";
import { formatSentAt } from "@/lib/format";
import { withSignedUrls } from "@/lib/photos/signed";

export const metadata: Metadata = { title: "Check-in" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CheckInDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  // Row-level security: another client's check-in comes back as nothing.
  const { data: c } = await supabase.from("check_ins").select("*").eq("id", id).maybeSingle();
  if (!c) notFound();

  const { data: photoRows } = await supabase
    .from("check_in_photos")
    .select("id, storage_path, position")
    .eq("check_in_id", id)
    .order("position");
  const photos = await withSignedUrls(supabase, photoRows ?? []);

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
              <dd className="mt-0.5 whitespace-pre-line">{value || "—"}</dd>
            </div>
          ))}
        </dl>
        {photos.length > 0 && (
          <section className="rounded-2xl border border-oak-line bg-white px-5 py-4">
            <h2 className="font-semibold">Photos · {photos.length}</h2>
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {photos.map((p) => (
                <a
                  key={p.id}
                  href={p.url ?? undefined}
                  target="_blank"
                  rel="noreferrer"
                  className="block aspect-square overflow-hidden rounded-xl bg-oak-mist"
                >
                  {p.url && (
                    // eslint-disable-next-line @next/next/no-img-element -- private, short-lived links
                    <img src={p.url} alt={`Photo ${p.position}`} className="size-full object-cover" />
                  )}
                </a>
              ))}
            </div>
          </section>
        )}
        <section className="rounded-2xl border border-oak-line bg-white px-5 py-4">
          <h2 className="font-semibold">Coach reply</h2>
          <p className="mt-1 whitespace-pre-line text-oak-muted">{c.coach_reply || "Not replied yet."}</p>
        </section>
        <Link href="/history" className="inline-block font-semibold text-oak-olive underline">
          Back to history
        </Link>
      </main>
    </>
  );
}

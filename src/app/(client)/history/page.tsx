import type { Metadata } from "next";
import Link from "next/link";
import { ClientHeader } from "@/components/client-header";
import { formatChange, formatSentAt } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Check-in history" };

export default async function HistoryPage() {
  const supabase = await createClient();
  // Row-level security returns only this client's own check-ins.
  const { data: checkIns } = await supabase
    .from("check_ins")
    .select("id, week, sent_at, current_weight, previous_weight, coach_reply, reviewed_at, check_in_photos(count)")
    .order("week", { ascending: false });

  return (
    <>
      <ClientHeader title="History" subtitle="Past check-ins and coach replies" />
      <main className="mx-auto max-w-xl space-y-3 px-4 py-5">
        {!checkIns?.length && (
          <p className="rounded-2xl border border-oak-line bg-white p-6 text-oak-muted">
            No check-ins yet. Your first one shows up here after you send it.
          </p>
        )}
        {checkIns?.map((c) => {
          const change = formatChange(c.current_weight, c.previous_weight);
          const photos = (c.check_in_photos as { count: number }[] | null)?.[0]?.count ?? 0;
          return (
            <Link
              key={c.id}
              href={`/history/${c.id}`}
              className="block rounded-2xl border border-oak-line bg-white p-5 hover:border-oak-sage"
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-lg font-semibold">Week {c.week}</span>
                <span className="text-sm text-oak-muted">{formatSentAt(c.sent_at)}</span>
              </div>
              <p className="mt-1 text-oak-muted">
                {c.current_weight != null ? `${c.current_weight} lb` : "—"}
                {change && <span className="font-semibold text-oak-ink"> · {change}</span>}
                {photos > 0 && ` · ${photos} photo${photos > 1 ? "s" : ""}`}
              </p>
              {c.reviewed_at ? (
                <p className="mt-2 line-clamp-2 rounded-xl bg-oak-stone px-3 py-2">
                  <span className="font-semibold">Coach: </span>
                  {c.coach_reply || "Reviewed"}
                </p>
              ) : (
                <p className="mt-2 text-sm font-semibold text-oak-amber">Waiting for your coach</p>
              )}
            </Link>
          );
        })}
      </main>
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { ClientHeader } from "@/components/client-header";
import { createClient } from "@/lib/supabase/server";
import { formatChange, formatSentAt } from "@/lib/format";

export const metadata: Metadata = { title: "Check-in history" };

export default async function HistoryPage() {
  const supabase = await createClient();
  // Row-level security returns only this client's own check-ins.
  const { data: checkIns } = await supabase
    .from("check_ins")
    .select("id, week, sent_at, current_weight, previous_weight, reviewed_at")
    .order("week", { ascending: false });

  return (
    <>
      <ClientHeader title="History" subtitle="Past check-ins and coach replies" />
      <main className="mx-auto max-w-xl px-4 py-5">
        {!checkIns?.length ? (
          <p className="rounded-2xl border border-oak-line bg-white p-6 text-oak-muted">
            No check-ins yet.
          </p>
        ) : (
          <ul className="divide-y divide-oak-line overflow-hidden rounded-2xl border border-oak-line bg-white">
            {checkIns.map((c) => (
              <li key={c.id}>
                <Link href={`/history/${c.id}`} className="flex items-center justify-between px-5 py-4 hover:bg-oak-stone">
                  <span>
                    <span className="block font-semibold">Week {c.week}</span>
                    <span className="text-sm text-oak-muted">{formatSentAt(c.sent_at)}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-semibold">{c.current_weight ?? "—"} lb</span>
                    <span className="text-sm text-oak-muted">
                      {c.reviewed_at ? "Coach replied" : formatChange(c.current_weight, c.previous_weight) ?? ""}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-4 text-sm text-oak-muted">The full history screen comes in Step 7.</p>
      </main>
    </>
  );
}

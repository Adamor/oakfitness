import type { Metadata } from "next";
import Link from "next/link";
import { coachNames } from "@/lib/coaches";
import { formatChange, formatSentAt, formatShortSentAt, weightChange } from "@/lib/format";
import { withSignedUrls } from "@/lib/photos/signed";
import { createClient } from "@/lib/supabase/server";
import { startOfCheckInWeek } from "@/lib/week";
import { ReplyPanel } from "./reply-form";

export const metadata: Metadata = { title: "Check-ins" };

type Who = { full_name: string | null; coach_id: string | null } | null;

type QueueItem = {
  id: string;
  week: number;
  sent_at: string;
  current_weight: number | null;
  previous_weight: number | null;
  goal_changes: string | null;
  has_deviations: boolean;
  reviewed_at: string | null;
  client_id: string;
  client: { profile: Who } | null;
};

type Tab = "review" | "reviewed" | "missing";

const first = (name: string | null | undefined) => name?.split(" ")[0] ?? "";

export default async function CoachCheckInsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; id?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const weekStart = startOfCheckInWeek();

  // Row-level security: coaches get their own clients, admins get everyone.
  // Unreviewed check-ins stay in the queue until someone replies, whatever week they're from.
  const columns =
    "id, week, sent_at, current_weight, previous_weight, goal_changes, has_deviations, reviewed_at, client_id, client:clients(profile:profiles!clients_id_fkey(full_name, coach_id))";
  const [unreviewedRes, reviewedRes, clientsRes, sentRes] = await Promise.all([
    supabase.from("check_ins").select(columns).is("reviewed_at", null).order("sent_at", { ascending: false }).returns<QueueItem[]>(),
    supabase
      .from("check_ins")
      .select(columns)
      .not("reviewed_at", "is", null)
      .gte("sent_at", weekStart.toISOString())
      .order("sent_at", { ascending: false })
      .returns<QueueItem[]>(),
    supabase
      .from("clients")
      .select("id, profile:profiles!clients_id_fkey(full_name, coach_id)")
      .eq("status", "active")
      .returns<{ id: string; profile: Who }[]>(),
    supabase.from("check_ins").select("client_id").gte("sent_at", weekStart.toISOString()),
  ]);
  const loadError = [unreviewedRes, reviewedRes, clientsRes, sentRes].find((r) => r.error)?.error;
  if (loadError) console.error("check-in queue:", loadError.message);

  const toReview = unreviewedRes.data ?? [];
  const reviewed = reviewedRes.data ?? [];
  const clients = clientsRes.data;
  const sentThisWeek = new Set((sentRes.data ?? []).map((c) => c.client_id as string));
  const coaches = await coachNames(supabase, [
    ...toReview.map((c) => c.client?.profile?.coach_id),
    ...reviewed.map((c) => c.client?.profile?.coach_id),
    ...(clients ?? []).map((c) => c.profile?.coach_id),
  ]);
  const coachOf = (who: Who | undefined) => first(coaches.get(who?.coach_id ?? ""));
  const missing = (clients ?? [])
    .filter((c) => !sentThisWeek.has(c.id))
    .sort((a, b) => (a.profile?.full_name ?? "").localeCompare(b.profile?.full_name ?? ""));

  const tab: Tab = params.tab === "reviewed" || params.tab === "missing" ? params.tab : "review";
  const shown = tab === "review" ? toReview : reviewed;
  const selectedId = params.id ?? (tab !== "missing" ? shown[0]?.id : undefined);

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "review", label: "To review", count: toReview.length },
    { key: "reviewed", label: "Reviewed", count: reviewed.length },
    { key: "missing", label: "Not in yet", count: missing.length },
  ];

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(300px,380px)_1fr]">
      <aside className="overflow-hidden rounded-2xl border border-oak-line bg-white">
        <div className="p-5">
          <h1 className="text-2xl font-bold tracking-tight">This week&apos;s check-ins</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            {tabs.map((t) => (
              <Link
                key={t.key}
                href={`/coach/check-ins?tab=${t.key}`}
                className={`rounded-full px-4 py-1.5 font-semibold ${
                  tab === t.key ? "bg-oak-ink text-white" : "bg-oak-line/70 text-oak-ink hover:bg-oak-line"
                }`}
              >
                {t.label} · {t.count}
              </Link>
            ))}
          </div>
        </div>

        {loadError && (
          <div className="border-t border-oak-line px-5 py-4">
            <LoadError message={loadError.message} />
          </div>
        )}
        {tab === "missing" ? (
          <ul className="divide-y divide-oak-line border-t border-oak-line">
            {missing.map((c) => (
              <li key={c.id} className="px-5 py-4">
                <Link href={`/coach/clients/${c.id}`} className="block">
                  <span className="block text-lg font-semibold">{c.profile?.full_name}</span>
                  <span className="text-oak-muted">Coach {coachOf(c.profile) || "not assigned"}</span>
                </Link>
              </li>
            ))}
            {!missing.length && <li className="px-5 py-4 text-oak-muted">Everyone has checked in.</li>}
          </ul>
        ) : (
          <ul className="divide-y divide-oak-line border-t border-oak-line">
            {shown.map((c) => {
              const change = weightChange(c.current_weight, c.previous_weight);
              const active = c.id === selectedId;
              return (
                <li key={c.id}>
                  <Link
                    href={`/coach/check-ins?tab=${tab}&id=${c.id}`}
                    aria-current={active ? "true" : undefined}
                    className={`block border-l-4 px-5 py-4 ${
                      active ? "border-oak-olive bg-oak-stone" : "border-transparent hover:bg-oak-stone/60"
                    }`}
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="text-lg font-semibold">{c.client?.profile?.full_name}</span>
                      <span className="shrink-0 text-sm text-oak-muted">
                        {new Date(c.sent_at) >= weekStart ? formatShortSentAt(c.sent_at) : `Week ${c.week}`}
                      </span>
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-oak-muted">
                      <span>Coach {coachOf(c.client?.profile) || "—"}</span>
                      {change != null && (
                        <span className="font-semibold text-oak-ink">· {formatChange(c.current_weight, c.previous_weight)}</span>
                      )}
                      {c.goal_changes && <Flag>Goal change</Flag>}
                      {c.has_deviations && <Flag>Deviation</Flag>}
                    </span>
                  </Link>
                </li>
              );
            })}
            {!shown.length && (
              <li className="px-5 py-4 text-oak-muted">
                {tab === "review" ? "Nothing to review. Nice." : "No replies sent this week yet."}
              </li>
            )}
          </ul>
        )}
      </aside>

      <section>
        {selectedId ? (
          <CheckInDetail id={selectedId} />
        ) : (
          <p className="rounded-2xl border border-oak-line bg-white p-6 text-oak-muted">
            Pick a check-in from the list.
          </p>
        )}
      </section>
    </div>
  );
}

function Flag({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full bg-oak-amber-bg px-2.5 py-0.5 text-sm font-semibold text-oak-amber">
      {children}
    </span>
  );
}

async function CheckInDetail({ id }: { id: string }) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return <NotYours />;
  const supabase = await createClient();

  const { data: c, error } = await supabase
    .from("check_ins")
    .select(
      "*, client:clients(initial_goals, profile:profiles!clients_id_fkey(full_name, coach_id)), reviewer:profiles!check_ins_reviewed_by_fkey(full_name)",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("check-in detail:", error.message);
    return <LoadError message={error.message} />;
  }
  if (!c) return <NotYours />;

  const [{ data: history }, { data: photoRows }] = await Promise.all([
    supabase
      .from("check_ins")
      .select("week, current_weight")
      .eq("client_id", c.client_id)
      .lte("week", c.week)
      .order("week", { ascending: false })
      .limit(8),
    supabase.from("check_in_photos").select("id, storage_path, position").eq("check_in_id", id).order("position"),
  ]);
  const photos = await withSignedUrls(supabase, photoRows ?? []);

  const name: string = c.client?.profile?.full_name ?? "Client";
  const coachName = first((await coachNames(supabase, [c.client?.profile?.coach_id])).values().next().value);
  const change = weightChange(c.current_weight, c.previous_weight);
  const weights = (history ?? []).filter((h) => h.current_weight != null).reverse();
  const values = weights.map((w) => Number(w.current_weight));
  const lo = Math.min(...values) - 1;
  const hi = Math.max(...values);

  const rows: [string, string | null, boolean?][] = [
    ["Initial goals", c.client?.initial_goals ?? null],
    ["Current goals", c.current_goals],
    ["Changes to goals", c.goal_changes || "Nothing new", !c.goal_changes],
    ["Strength and energy", c.strength_energy],
    ["Current supplements", c.supplements],
    ["Deviations", c.has_deviations ? c.deviations || "Yes" : "None"],
    ["Additional info", c.additional_info],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-4xl font-bold tracking-tight">{name}</h2>
          <p className="mt-1 text-lg text-oak-muted">
            {coachName ? `Coach ${coachName} · ` : ""}Week {c.week} · sent {formatShortSentAt(c.sent_at)}
          </p>
        </div>
        <div className="flex gap-3">
          <span
            title="Coming in Step 6"
            className="cursor-not-allowed rounded-xl border border-oak-line bg-white px-4 py-2.5 font-semibold text-oak-muted"
          >
            Export history (.xlsx)
          </span>
          <Link
            href={`/coach/plans/${c.client_id}`}
            className="rounded-xl bg-oak-ink px-4 py-2.5 font-semibold text-white hover:bg-oak-ink/90"
          >
            Open plan
          </Link>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_1.4fr]">
        <div className="rounded-2xl border border-oak-line bg-white p-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-oak-muted">Current weight</p>
              <p className="text-4xl font-bold">{c.current_weight ?? "—"}</p>
            </div>
            <div>
              <p className="text-oak-muted">Last week</p>
              <p className="text-4xl font-bold text-oak-muted">{c.previous_weight ?? "—"}</p>
            </div>
          </div>
          {change != null && (
            <p className="mt-3 text-lg font-semibold">{formatChange(c.current_weight, c.previous_weight)} this week</p>
          )}
          <p className="mt-4 text-oak-muted">Photos · {photos.length}</p>
          {photos.length ? (
            <div className="mt-2 grid grid-cols-4 gap-2">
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
                    <img src={p.url} alt={`${name}, photo ${p.position}`} className="size-full object-cover" />
                  )}
                </a>
              ))}
            </div>
          ) : (
            <p className="mt-1 text-sm text-oak-muted">No photos this week.</p>
          )}
        </div>

        <div className="rounded-2xl border border-oak-line bg-white p-5">
          <p className="text-lg font-semibold">Weight, last {weights.length} week{weights.length === 1 ? "" : "s"}</p>
          <div className="mt-4 flex h-48 items-end gap-2" role="img" aria-label="Weight by week">
            {weights.map((w, i) => {
              const v = Number(w.current_weight);
              const pct = hi > lo ? 15 + ((v - lo) / (hi - lo)) * 85 : 60;
              return (
                <div key={w.week} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <span className="text-xs text-oak-muted">{v.toFixed(1)}</span>
                  <div
                    className={`w-full rounded-t-md ${i === weights.length - 1 ? "bg-oak-olive" : "bg-oak-sage-light"}`}
                    style={{ height: `${pct}%` }}
                  />
                  <span className="text-xs text-oak-muted">W{w.week}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <dl className="divide-y divide-oak-line rounded-2xl border border-oak-line bg-white">
        {rows.map(([label, value, muted]) => (
          <div key={label} className="grid gap-1 px-5 py-4 sm:grid-cols-[220px_1fr]">
            <dt className="font-semibold text-oak-muted">{label}</dt>
            <dd className={`whitespace-pre-line text-lg ${muted ? "text-oak-muted" : ""}`}>{value || "—"}</dd>
          </div>
        ))}
      </dl>

      <ReplyPanel
        key={c.id}
        checkInId={c.id}
        clientId={c.client_id}
        clientName={first(name)}
        reviewed={
          c.reviewed_at
            ? { reply: c.coach_reply, by: c.reviewer?.full_name ?? null, at: formatSentAt(c.reviewed_at) }
            : null
        }
      />
    </div>
  );
}

function NotYours() {
  return (
    <p className="rounded-2xl border border-oak-line bg-white p-6 text-oak-muted">
      This check-in doesn&apos;t exist, or isn&apos;t one of your clients&apos;.
    </p>
  );
}

function LoadError({ message }: { message: string }) {
  return (
    <p role="alert" className="rounded-xl bg-oak-amber-bg px-4 py-3 font-medium text-oak-amber">
      Couldn&apos;t load check-ins. Tell Claude this message: {message}
    </p>
  );
}

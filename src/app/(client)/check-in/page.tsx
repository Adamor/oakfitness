import type { Metadata } from "next";
import { ClientHeader } from "@/components/client-header";
import { getProfile } from "@/lib/auth";
import { withSignedUrls } from "@/lib/photos/signed";
import { createClient } from "@/lib/supabase/server";
import { isDueToday, nextWeekNumber, startOfCheckInWeek } from "@/lib/week";
import { CheckInForm, type ExistingCheckIn } from "./check-in-form";

export const metadata: Metadata = { title: "Weekly check-in" };

export default async function CheckInPage() {
  const profile = (await getProfile())!;
  const supabase = await createClient();

  const [{ data: client }, { data: coach }, { data: recent }] = await Promise.all([
    supabase.from("clients").select("start_date, initial_goals, start_weight").eq("id", profile.id).maybeSingle(),
    profile.coach_id
      ? supabase.from("profiles").select("full_name").eq("id", profile.coach_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("check_ins")
      .select("*")
      .eq("client_id", profile.id)
      .order("week", { ascending: false })
      .limit(2),
  ]);

  // This week's check-in is the one sent since Monday; otherwise a new one.
  const current = recent?.[0] && new Date(recent[0].sent_at) >= startOfCheckInWeek() ? recent[0] : null;
  const previous = current ? recent?.[1] : recent?.[0];
  const week = current?.week ?? nextWeekNumber(client?.start_date ?? null, recent?.[0]?.week ?? null);
  const coachName = coach?.full_name?.split(" ")[0] ?? null;

  let photos: Awaited<ReturnType<typeof withSignedUrls>> = [];
  if (current) {
    const { data } = await supabase
      .from("check_in_photos")
      .select("id, storage_path, position")
      .eq("check_in_id", current.id)
      .order("position");
    photos = await withSignedUrls(supabase, data ?? []);
  }

  const badge = current
    ? current.reviewed_at
      ? { text: "Coach replied", cls: "bg-oak-sage-light text-oak-ink" }
      : { text: "Sent", cls: "bg-oak-sage-light text-oak-ink" }
    : { text: isDueToday() ? "Due today" : "Due Sunday", cls: "bg-oak-amber-bg text-oak-amber" };

  return (
    <>
      <ClientHeader
        title={`Week ${week} check-in`}
        subtitle={
          <>
            {coachName ? `Goes to Coach ${coachName}` : "Goes to your coach"} ·{" "}
            <span className="text-oak-required">*</span> required
          </>
        }
        aside={<span className={`rounded-full px-4 py-2 font-semibold ${badge.cls}`}>{badge.text}</span>}
      />
      <main className="mx-auto max-w-xl px-4 py-5">
        <CheckInForm
          coachName={coachName}
          initialGoals={client?.initial_goals ?? null}
          lockedPreviousWeight={
            current ? current.previous_weight : previous?.current_weight ?? null
          }
          startWeight={client?.start_weight != null ? Number(client.start_weight) : null}
          lastSupplements={previous?.supplements ?? null}
          existing={current as ExistingCheckIn | null}
          existingPhotos={photos}
        />
      </main>
    </>
  );
}

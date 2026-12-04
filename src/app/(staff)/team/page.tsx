import type { Metadata } from "next";
import { StaffPageTitle } from "@/components/staff-page";
import { requireRole } from "@/lib/auth";
import { clientsMissingCheckIn, isTestAddress } from "@/lib/reminders";
import { createClient } from "@/lib/supabase/server";
import { InviteForm, PersonRow, TestReminderButton, type Person } from "./team-ui";

export const metadata: Metadata = { title: "Team" };

const ORDER = { admin: 0, coach: 1, client: 2 } as const;

export default async function TeamPage() {
  const me = await requireRole("admin");
  const supabase = await createClient();
  // Admins see every profile (row-level security).
  const [{ data: profiles }, { data: clients }, { missing }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, role, coach_id, assistant_coach_id"),
    supabase.from("clients").select("id, status, client_type"),
    clientsMissingCheckIn(supabase),
  ]);
  const status = new Map((clients ?? []).map((c) => [c.id as string, c.status as Person["status"]]));
  const inGym = new Set((clients ?? []).filter((c) => c.client_type === "in_gym").map((c) => c.id as string));
  const counts = new Map<string, number>();
  const assisting = new Map<string, number>();
  for (const p of profiles ?? []) {
    if (p.role !== "client") continue;
    if (p.coach_id) counts.set(p.coach_id, (counts.get(p.coach_id) ?? 0) + 1);
    if (p.assistant_coach_id) assisting.set(p.assistant_coach_id, (assisting.get(p.assistant_coach_id) ?? 0) + 1);
  }
  const people: Person[] = (profiles ?? [])
    .map((p) => ({
      id: p.id,
      name: p.full_name ?? p.email,
      email: p.email,
      role: p.role,
      coach_id: p.coach_id,
      assistant_coach_id: p.assistant_coach_id,
      status: status.get(p.id) ?? null,
      inGym: inGym.has(p.id),
      clientCount: counts.get(p.id) ?? 0,
      assistingCount: assisting.get(p.id) ?? 0,
    }))
    .sort((a, b) => ORDER[a.role as keyof typeof ORDER] - ORDER[b.role as keyof typeof ORDER] || a.name.localeCompare(b.name));
  const coaches = people.filter((p) => p.role !== "client");
  const remind = missing.filter((m) => !isTestAddress(m.email));

  return (
    <div className="space-y-6">
      <StaffPageTitle title="Team" subtitle="Add and remove coaches, invite clients, change roles, assign coaches" />
      <InviteForm coaches={coaches} />

      <section className="overflow-x-auto rounded-2xl border border-oak-line bg-white">
        <table className="w-full min-w-[760px] text-left">
          <thead className="text-xs font-semibold tracking-wide text-oak-muted uppercase">
            <tr className="border-b border-oak-line">
              <th className="px-5 py-3">Person</th>
              <th className="px-3">Role</th>
              <th className="px-3">Coach · assistant</th>
              <th className="px-3">Status</th>
              <th className="px-3" />
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <PersonRow key={p.id} p={p} coaches={coaches} isMe={p.id === me.id} />
            ))}
          </tbody>
        </table>
      </section>
      <p className="text-sm text-oak-muted">
        Switch a client between online and in the gym, or pause them, on their Intake page (Clients → the client → Intake and goals). Paused clients get no reminders; in-gym clients only see check-ins.
      </p>

      <section className="space-y-3 rounded-2xl border border-oak-line bg-white p-5">
        <h2 className="text-xl font-bold">Check-in reminders</h2>
        <p className="text-oak-muted">
          Sent automatically on Saturday morning and Sunday evening (Eastern) to active clients who haven&apos;t checked in that week.
          {remind.length
            ? ` Right now that would be: ${remind.map((m) => m.name).join(", ")}.`
            : " Right now that's nobody."}
        </p>
        <TestReminderButton />
      </section>
    </div>
  );
}

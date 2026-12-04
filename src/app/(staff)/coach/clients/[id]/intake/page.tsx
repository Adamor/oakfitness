import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StaffPageTitle } from "@/components/staff-page";
import { createClient } from "@/lib/supabase/server";
import { easternDate } from "@/lib/week";
import { IntakeForm, type IntakeValues } from "./intake-form";

export const metadata: Metadata = { title: "Intake" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function IntakePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();

  // Row-level security: another coach's client comes back as nothing.
  const [{ data: client }, { data: intakes }] = await Promise.all([
    supabase
      .from("clients")
      .select("id, start_date, status, client_type, sex, birth_date, height_in, start_weight, initial_goals, injuries, profile:profiles!clients_id_fkey(full_name, email)")
      .eq("id", id)
      .returns<(Omit<IntakeValues, "clientId" | "intake"> & { id: string; profile: { full_name: string | null; email: string } | null })[]>()
      .maybeSingle(),
    supabase.from("intake_assessments").select("*").eq("client_id", id).order("assessed_on", { ascending: false }).limit(1),
  ]);
  if (!client) notFound();

  const name = client.profile?.full_name ?? client.profile?.email ?? "Client";
  return (
    <div className="mx-auto max-w-4xl">
      <p className="text-oak-muted">
        <Link href={`/coach/clients/${id}`} className="hover:underline">
          {name}
        </Link>
      </p>
      <StaffPageTitle title="Intake" subtitle="Goals, injuries and assessment results. These fill the Overview tab of the Excel export." />
      <IntakeForm
        today={easternDate()}
        v={{
          clientId: id,
          start_date: client.start_date,
          status: client.status,
          client_type: client.client_type,
          sex: client.sex,
          birth_date: client.birth_date,
          height_in: client.height_in != null ? Number(client.height_in) : null,
          start_weight: client.start_weight != null ? Number(client.start_weight) : null,
          initial_goals: client.initial_goals,
          injuries: client.injuries,
          intake: intakes?.[0] ?? null,
        }}
      />
    </div>
  );
}

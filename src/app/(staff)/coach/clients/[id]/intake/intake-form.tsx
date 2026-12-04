"use client";

import { useActionState } from "react";
import { FIVE_REP_MAX_LIFTS, MOBILITY_TESTS, BODY_SCAN, scanLabel } from "@/lib/intake";
import { saveIntake, type IntakeState } from "./actions";

export type IntakeValues = {
  clientId: string;
  start_date: string | null;
  status: "active" | "paused";
  client_type: "online" | "in_gym";
  sex: "male" | "female" | null;
  birth_date: string | null;
  height_in: number | null;
  start_weight: number | null;
  initial_goals: string | null;
  injuries: string | null;
  intake: {
    id: string;
    assessed_on: string;
    primary_goal: string | null;
    injuries_considerations: string | null;
    program_thoughts: string | null;
    summary: string | null;
    body_composition_notes: string | null;
    mobility_summary: string | null;
    mobility_results: Record<string, string>;
    five_rep_maxes: Record<string, string>;
    body_scan: Record<string, number>;
  } | null;
};

const input =
  "mt-1 w-full rounded-xl border border-oak-line bg-white px-3 py-2 text-base outline-none focus:border-oak-olive focus:ring-2 focus:ring-oak-olive/20";

export function IntakeForm({ v, today }: { v: IntakeValues; today: string }) {
  const [state, action, pending] = useActionState<IntakeState, FormData>(saveIntake, { status: "idle" });
  const i = v.intake;

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="client_id" value={v.clientId} />
      {i && <input type="hidden" name="intake_id" value={i.id} />}

      <Section title="Client" hint="Initial goals show at the top of the client's weekly check-in.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Start date">
            <input type="date" name="start_date" defaultValue={v.start_date ?? ""} className={input} />
          </Field>
          <Field label="Status">
            <select name="status" defaultValue={v.status} className={input}>
              <option value="active">Active</option>
              <option value="paused">Paused (no reminders, not counted as missing)</option>
            </select>
          </Field>
        </div>
        <fieldset>
          <legend className="text-sm font-semibold">Where they train</legend>
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            {(
              [
                ["online", "Online", "The whole app: check-ins, My plan, food list, Excel download."],
                ["in_gym", "In the gym", "Check-ins and their history only. You still build and export their plan."],
              ] as const
            ).map(([value, label, hint]) => (
              <label key={value} className="flex cursor-pointer gap-3 rounded-xl border border-oak-line p-3 has-[:checked]:border-oak-olive has-[:checked]:bg-oak-sage-light/20">
                <input type="radio" name="client_type" value={value} defaultChecked={v.client_type === value} className="mt-1 accent-oak-olive" />
                <span>
                  <span className="block font-semibold">{label}</span>
                  <span className="text-sm text-oak-muted">{hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Starting weight (lb)">
            <input
              name="start_weight"
              inputMode="decimal"
              placeholder="lb"
              defaultValue={v.start_weight ?? ""}
              className={input}
            />
          </Field>
          <Field label="Sex">
            <select name="sex" defaultValue={v.sex ?? ""} className={input}>
              <option value="">Not set</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
            </select>
          </Field>
          <Field label="Date of birth">
            <input type="date" name="birth_date" max={today} defaultValue={v.birth_date ?? ""} className={input} />
          </Field>
          <div>
            <span className="text-sm font-semibold">Height</span>
            <div className="flex gap-2">
              <label className="flex-1">
                <span className="sr-only">Feet</span>
                <input
                  name="height_ft"
                  inputMode="numeric"
                  placeholder="ft"
                  defaultValue={v.height_in != null ? Math.floor(v.height_in / 12) : ""}
                  className={input}
                />
              </label>
              <label className="flex-1">
                <span className="sr-only">Inches</span>
                <input
                  name="height_inches"
                  inputMode="decimal"
                  placeholder="in"
                  defaultValue={v.height_in != null ? Math.round((v.height_in % 12) * 10) / 10 : ""}
                  className={input}
                />
              </label>
            </div>
          </div>
        </div>
        <p className="-mt-2 text-sm text-oak-muted">
          Used by the diet plan&apos;s targets calculator. The starting weight is used until their first check-in, and fills in
          &ldquo;Last week&apos;s weight&rdquo; on that check-in.
        </p>
        <Field label="Initial goals">
          <textarea name="initial_goals" rows={2} defaultValue={v.initial_goals ?? ""} className={input} />
        </Field>
        <Field label="Injuries">
          <textarea name="injuries" rows={2} defaultValue={v.injuries ?? ""} className={input} />
        </Field>
      </Section>

      <Section title="Summary" hint="The top of the Overview tab in the Excel export.">
        <Field label="Primary client goal">
          <textarea name="primary_goal" rows={2} defaultValue={i?.primary_goal ?? ""} className={input} />
        </Field>
        <Field label="Injuries / conditions / considerations">
          <textarea name="injuries_considerations" rows={2} defaultValue={i?.injuries_considerations ?? ""} className={input} />
        </Field>
        <Field label="Program thoughts">
          <textarea name="program_thoughts" rows={2} defaultValue={i?.program_thoughts ?? ""} className={input} />
        </Field>
        <Field label="Summary">
          <textarea name="summary" rows={2} defaultValue={i?.summary ?? ""} className={input} />
        </Field>
      </Section>

      <Section title="Intro assessment">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Assessment date">
            <input type="date" name="assessed_on" defaultValue={i?.assessed_on ?? today} className={input} />
          </Field>
        </div>
        <Field label="Body composition notes">
          <textarea name="body_composition_notes" rows={2} defaultValue={i?.body_composition_notes ?? ""} className={input} />
        </Field>
        <Field label="Mobility summary">
          <textarea name="mobility_summary" rows={2} defaultValue={i?.mobility_summary ?? ""} className={input} />
        </Field>
        <div className="grid gap-6 lg:grid-cols-2">
          {(["passive", "active"] as const).map((kind) => (
            <fieldset key={kind} className="space-y-3">
              <legend className="font-semibold capitalize text-oak-olive">{kind}</legend>
              {MOBILITY_TESTS[kind].map((test) => (
                <Field key={test} label={test}>
                  <input name={`mobility:${test}`} defaultValue={i?.mobility_results?.[test] ?? ""} className={input} />
                </Field>
              ))}
            </fieldset>
          ))}
        </div>
      </Section>

      <details
        open={Object.keys(i?.body_scan ?? {}).length > 0}
        className="group rounded-2xl border border-oak-line bg-white p-5 [&_summary::-webkit-details-marker]:hidden"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
          <span>
            <span className="text-xl font-bold">Optional body scan</span>
            <span className="mt-1 block text-sm text-oak-muted">
              If they have a smart scale (like Hume), copy the numbers from its app. Leave anything they don&apos;t have empty.
            </span>
          </span>
          <span className="text-sm font-semibold text-oak-olive group-open:hidden">Add results</span>
          <span className="hidden text-sm font-semibold text-oak-olive group-open:inline">Hide</span>
        </summary>
        <div className="mt-4 space-y-5">
          {BODY_SCAN.map((g) => (
            <fieldset key={g.group} className="space-y-3">
              <legend className="font-semibold text-oak-olive">{g.group}</legend>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {g.metrics.map((m) => (
                  <Field key={m.key} label={scanLabel(m)}>
                    <input name={`scan:${m.key}`} inputMode="decimal" defaultValue={i?.body_scan?.[m.key] ?? ""} className={input} />
                  </Field>
                ))}
              </div>
            </fieldset>
          ))}
          <p className="text-sm text-oak-muted">
            Body fat is used by the diet calculator when the diet plan has no estimate. The weight becomes the starting weight if that&apos;s empty.
          </p>
        </div>
      </details>

      <Section title="Optional 5-rep max assessment" hint="A plain number (225) shows as 225 x 5 in the export.">
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {FIVE_REP_MAX_LIFTS.map((lift) => (
            <Field key={lift} label={lift}>
              <input name={`max:${lift}`} defaultValue={i?.five_rep_maxes?.[lift] ?? ""} placeholder="e.g. 225" className={input} />
            </Field>
          ))}
        </div>
      </Section>

      <div className="sticky bottom-4 flex items-center gap-4 rounded-2xl border border-oak-line bg-white/95 p-4 shadow-sm backdrop-blur">
        <button type="submit" disabled={pending} className="rounded-xl bg-oak-olive px-5 py-2.5 font-semibold text-white disabled:opacity-60">
          {pending ? "Saving…" : "Save intake"}
        </button>
        {state.status !== "idle" && (
          <span role="status" className={`font-medium ${state.status === "error" ? "text-oak-required" : "text-oak-olive"}`}>
            {state.message}
          </span>
        )}
      </div>
    </form>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl border border-oak-line bg-white p-5">
      <div>
        <h2 className="text-xl font-bold">{title}</h2>
        {hint && <p className="text-sm text-oak-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      {children}
    </label>
  );
}

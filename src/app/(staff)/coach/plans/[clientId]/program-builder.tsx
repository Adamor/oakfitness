"use client";

import { useState } from "react";
import { weekDate } from "@/lib/plans";
import { Text, TextArea } from "./diet-builder";
import { SaveStatus, useSaver } from "./use-saver";
import { VersionBar } from "./version-bar";

export type Program = {
  id: string;
  name: string;
  status: "draft" | "live";
  weeks: number;
  live_from: string | null;
  injuries: string | null;
  goals_notes: string | null;
};
export type Day = { id: string; label: string; position: number; exercises: { id: string; name: string; position: number }[] };
export type Entry = { exercise_id: string; week: number; sets_reps: string | null; performance: string | null; notes: string | null };
type Field = "sets_reps" | "performance" | "notes";

const cell = "w-full rounded-md border border-transparent bg-transparent px-1.5 py-1 outline-none hover:border-oak-line focus:border-oak-olive focus:bg-white";

export function ProgramBuilder({
  clientId,
  program: initialProgram,
  days: initialDays,
  entries: initialEntries,
  liveName,
}: {
  clientId: string;
  program: Program;
  days: Day[];
  entries: Entry[];
  liveName: string | null;
}) {
  const { supabase, run, status, flush } = useSaver();
  const [program, setProgram] = useState(initialProgram);
  const [days, setDays] = useState(initialDays);
  const [dayId, setDayId] = useState<string | null>(initialDays[0]?.id ?? null);
  const [entries, setEntries] = useState(() => new Map(initialEntries.map((e) => [`${e.exercise_id}:${e.week}`, e])));

  const day = days.find((d) => d.id === dayId) ?? days[0];
  const weeks = Array.from({ length: program.weeks }, (_, i) => i + 1);

  function saveProgram(patch: Partial<Program>) {
    setProgram((p) => ({ ...p, ...patch }));
    run(() => supabase.from("programs").update(patch).eq("id", program.id));
  }
  function saveEntry(exerciseId: string, week: number, field: Field, value: string) {
    const v = value.trim() || null;
    const key = `${exerciseId}:${week}`;
    setEntries((m) => {
      const next = new Map(m);
      const old = next.get(key) ?? { exercise_id: exerciseId, week, sets_reps: null, performance: null, notes: null };
      next.set(key, { ...old, [field]: v });
      return next;
    });
    run(() =>
      supabase.from("program_entries").upsert({ exercise_id: exerciseId, week, [field]: v }, { onConflict: "exercise_id,week" }),
    );
  }
  function updateDay(id: string, patch: Partial<Day>) {
    setDays((ds) => ds.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  }
  async function addDay() {
    const position = Math.max(0, ...days.map((d) => d.position)) + 1;
    const label = `Day ${String.fromCharCode(64 + position)}`;
    const res = await run<{ id: string }>(() =>
      supabase.from("program_days").insert({ program_id: program.id, label, position }).select("id").single(),
    );
    if (res.ok && res.data) {
      const id = (res.data as { id: string }).id;
      setDays((ds) => [...ds, { id, label, position, exercises: [] }]);
      setDayId(id);
    }
  }
  async function removeDay() {
    if (!day || !confirm(`Delete ${day.label} and its exercises?`)) return;
    const res = await run(() => supabase.from("program_days").delete().eq("id", day.id));
    if (res.ok) {
      setDays((ds) => ds.filter((d) => d.id !== day.id));
      setDayId(null);
    }
  }
  async function addExercise() {
    if (!day) return;
    const position = Math.max(0, ...day.exercises.map((e) => e.position)) + 1;
    const res = await run<{ id: string }>(() =>
      supabase.from("program_exercises").insert({ day_id: day.id, name: "New exercise", position }).select("id").single(),
    );
    if (res.ok && res.data) {
      updateDay(day.id, { exercises: [...day.exercises, { id: (res.data as { id: string }).id, name: "New exercise", position }] });
    }
  }
  function renameExercise(exId: string, name: string) {
    if (!day) return;
    updateDay(day.id, { exercises: day.exercises.map((e) => (e.id === exId ? { ...e, name } : e)) });
    run(() => supabase.from("program_exercises").update({ name }).eq("id", exId));
  }
  async function removeExercise(exId: string, name: string) {
    if (!day || !confirm(`Remove ${name} and everything logged for it?`)) return;
    const res = await run(() => supabase.from("program_exercises").delete().eq("id", exId));
    if (res.ok) updateDay(day.id, { exercises: day.exercises.filter((e) => e.id !== exId) });
  }

  return (
    <section className="rounded-2xl border border-oak-line bg-white">
      <div className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold">Program</h2>
            <p className="text-oak-muted">{program.weeks} weeks · scroll sideways for later weeks</p>
          </div>
          <SaveStatus status={status} />
        </div>
        <VersionBar kind="program" clientId={clientId} id={program.id} status={initialProgram.status} liveFrom={program.live_from} liveName={liveName} flush={flush} />

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="rounded-xl bg-oak-stone px-4 py-3">
            <span className="text-sm text-oak-muted">Block name</span>
            <Text value={program.name} onSave={(name) => saveProgram({ name: name || "Block" })} className="mt-1 w-full bg-transparent text-lg font-semibold outline-none" />
          </label>
          <label className="rounded-xl bg-oak-stone px-4 py-3">
            <span className="text-sm text-oak-muted">Week 1 starts</span>
            <input
              type="date"
              value={program.live_from ?? ""}
              onChange={(e) => saveProgram({ live_from: e.target.value || null })}
              className="mt-1 w-full bg-transparent text-lg font-semibold outline-none"
            />
          </label>
          <label className="rounded-xl bg-oak-stone px-4 py-3">
            <span className="text-sm text-oak-muted">Weeks</span>
            <select
              value={program.weeks}
              onChange={(e) => saveProgram({ weeks: Number(e.target.value) })}
              className="mt-1 w-full bg-transparent text-lg font-semibold outline-none"
            >
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          <label className="block rounded-xl bg-oak-amber-bg p-4 text-oak-amber">
            <span className="font-semibold">Injuries</span>
            <TextArea
              value={program.injuries ?? ""}
              rows={2}
              onSave={(v) => saveProgram({ injuries: v.trim() || null })}
              className="mt-1 w-full rounded-lg bg-white/60 px-2 py-1 text-oak-ink outline-none focus:bg-white"
            />
          </label>
          <label className="block rounded-xl bg-oak-stone p-4">
            <span className="font-semibold">Goals / notes</span>
            <TextArea
              value={program.goals_notes ?? ""}
              rows={2}
              onSave={(v) => saveProgram({ goals_notes: v.trim() || null })}
              className="mt-1 w-full rounded-lg bg-white/60 px-2 py-1 outline-none focus:bg-white"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {days.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDayId(d.id)}
              aria-pressed={d.id === day?.id}
              className={`rounded-xl border px-4 py-2 font-semibold ${d.id === day?.id ? "border-oak-ink bg-oak-ink text-white" : "border-oak-line bg-white hover:bg-oak-stone"}`}
            >
              {d.label}
            </button>
          ))}
        </div>
        {day && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-sm text-oak-muted" htmlFor="day-label">
              Day name
            </label>
            <Text
              id="day-label"
              value={day.label}
              onSave={(label) => {
                updateDay(day.id, { label: label || day.label });
                run(() => supabase.from("program_days").update({ label: label || day.label }).eq("id", day.id));
              }}
              className="rounded-lg border border-oak-line px-2 py-1"
            />
            <button type="button" onClick={removeDay} className="text-sm font-semibold text-oak-muted hover:text-oak-required">
              Delete day
            </button>
          </div>
        )}
      </div>

      {day && (
        <div className="overflow-x-auto border-t border-oak-line">
          <table className="text-left text-sm">
            <thead>
              <tr className="border-b border-oak-line">
                <th rowSpan={2} className="sticky left-0 z-10 min-w-52 bg-white px-4 align-bottom text-xs tracking-wide text-oak-muted uppercase">
                  Exercise
                </th>
                {weeks.map((w) => {
                  const d = weekDate(program.live_from, w);
                  return (
                    <th key={w} colSpan={3} className="border-l border-oak-line px-3 pt-3 pb-1 font-semibold">
                      Week {w}
                      {d && <span className="font-normal text-oak-muted"> · Mon {d.getUTCMonth() + 1}/{d.getUTCDate()}</span>}
                    </th>
                  );
                })}
              </tr>
              <tr className="border-b border-oak-line text-xs tracking-wide text-oak-muted uppercase">
                {weeks.map((w) => (
                  <Fragment3 key={w} />
                ))}
              </tr>
            </thead>
            <tbody>
              {[...day.exercises]
                .sort((a, b) => a.position - b.position)
                .map((ex) => (
                  <tr key={ex.id} className="border-b border-oak-line align-top">
                    <td className="sticky left-0 z-10 bg-white px-3 py-2">
                      <div className="flex items-start gap-1">
                        <Text value={ex.name} onSave={(n) => renameExercise(ex.id, n || ex.name)} className={`${cell} font-semibold`} />
                        <button type="button" onClick={() => removeExercise(ex.id, ex.name)} aria-label={`Remove ${ex.name}`} className="rounded px-1.5 py-1 text-oak-muted hover:text-oak-required">
                          ×
                        </button>
                      </div>
                    </td>
                    {weeks.map((w) => {
                      const e = entries.get(`${ex.id}:${w}`);
                      return (["sets_reps", "performance", "notes"] as const).map((f, i) => (
                        <td key={`${w}-${f}`} className={`py-1.5 ${i === 0 ? "w-20 border-l border-oak-line pl-2" : f === "performance" ? "w-36" : "w-32 pr-2"}`}>
                          <Text
                            value={e?.[f] ?? ""}
                            aria-label={`${ex.name}, week ${w}, ${f.replace("_", " ")}`}
                            placeholder={f === "performance" ? "not logged yet" : ""}
                            onSave={(v) => saveEntry(ex.id, w, f, v)}
                            className={`${cell} ${f === "performance" && e?.performance ? "font-medium" : ""} placeholder:text-oak-muted/60`}
                          />
                        </td>
                      ));
                    })}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex gap-2 border-t border-oak-line p-4">
        {day && (
          <button type="button" onClick={addExercise} className="rounded-xl border border-dashed border-oak-line px-4 py-2 font-semibold text-oak-muted hover:bg-oak-stone">
            + Add exercise
          </button>
        )}
        <button type="button" onClick={addDay} className="rounded-xl border border-dashed border-oak-line px-4 py-2 font-semibold text-oak-muted hover:bg-oak-stone">
          + Add day
        </button>
      </div>
    </section>
  );
}

function Fragment3() {
  return (
    <>
      <th className="border-l border-oak-line px-3 pb-2 font-semibold">Sets × reps</th>
      <th className="px-3 pb-2 font-semibold">Performance (lbs)</th>
      <th className="px-3 pb-2 font-semibold">Notes</th>
    </>
  );
}

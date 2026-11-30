"use client";

import { useState, useTransition } from "react";
import { logPerformance } from "./actions";

export function PerformanceInput({
  exerciseId,
  week,
  initial,
  placeholder,
}: {
  exerciseId: string;
  week: number;
  initial: string | null;
  placeholder: string;
}) {
  const [value, setValue] = useState(initial ?? "");
  const [saved, setSaved] = useState(initial ?? "");
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const [pending, start] = useTransition();
  const dirty = value.trim() !== saved.trim();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await logPerformance(exerciseId, week, value);
          if (res.ok) {
            setSaved(value);
            setStatus("saved");
          } else setStatus("error");
        });
      }}
      className="mt-3"
    >
      <label className="text-sm font-semibold text-oak-muted" htmlFor={`perf-${exerciseId}`}>
        Your performance (lb: reps)
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id={`perf-${exerciseId}`}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setStatus("idle");
          }}
          placeholder={placeholder}
          inputMode="text"
          autoComplete="off"
          className="min-w-0 flex-1 rounded-xl border border-oak-line bg-white px-3 py-2.5 text-base outline-none placeholder:text-oak-muted/60 focus:border-oak-olive focus:ring-2 focus:ring-oak-olive/20"
        />
        <button
          type="submit"
          disabled={pending || !dirty}
          className="rounded-xl bg-oak-olive px-4 font-semibold text-white disabled:opacity-40"
        >
          {pending ? "Saving…" : "Log"}
        </button>
      </div>
      {status === "saved" && !dirty && <p className="mt-1 text-sm font-medium text-oak-olive">Logged.</p>}
      {status === "error" && <p className="mt-1 text-sm font-medium text-oak-required">Couldn&apos;t save. Try again.</p>}
    </form>
  );
}

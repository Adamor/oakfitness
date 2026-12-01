"use client";

import { useActionState, useState } from "react";
import { importFromExcel, type ImportState } from "../import-actions";

/** Upload a filled-in Oak programming spreadsheet into this client's intake and a draft program. */
export function ImportPanel({ clientId }: { clientId: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ImportState, FormData>(importFromExcel, { status: "idle" });

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-xl border border-oak-line bg-white px-4 py-2.5 font-semibold hover:bg-oak-stone"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 20V9m0 0-4 4m4-4 4 4M5 4h14" />
        </svg>
        Import from Excel
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-30 flex items-start justify-center overflow-y-auto bg-oak-ink/40 p-4 pt-20" role="dialog" aria-modal="true" aria-label="Import from Excel">
    <form action={action} className="w-full max-w-lg space-y-3 rounded-2xl border border-oak-line bg-white p-5 shadow-xl">
      <input type="hidden" name="client_id" value={clientId} />
      <div>
        <h2 className="text-xl font-bold">Import from Excel</h2>
        <p className="text-oak-muted">
          Upload the client&apos;s Oak programming spreadsheet (.xlsx). The <span className="font-semibold">Overview</span> tab becomes a new
          intake assessment, and the <span className="font-semibold">Program</span> tab becomes a <span className="font-semibold">draft</span>{" "}
          program you can check before sending. It replaces an unsent draft; the client&apos;s live program doesn&apos;t change until you
          press Save + send. A file from Export to Excel works too.
        </p>
      </div>
      <input
        type="file"
        name="file"
        required
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-oak-stone file:px-4 file:py-2 file:font-semibold"
      />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-xl bg-oak-olive px-5 py-2.5 font-semibold text-white disabled:opacity-60">
          {pending ? "Importing…" : "Import"}
        </button>
        <button type="button" onClick={() => setOpen(false)} disabled={pending} className="rounded-xl border border-oak-line px-4 py-2.5 font-semibold">
          {state.status === "done" ? "Done" : "Close"}
        </button>
      </div>
      {state.status !== "idle" && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 ${state.status === "error" ? "bg-oak-required/10 text-oak-required" : "bg-oak-sage-light/50 text-oak-ink"}`}
        >
          <p className="font-medium">{state.message}</p>
          {!!state.warnings?.length && (
            <ul className="mt-1 list-disc pl-5 text-sm">
              {state.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </form>
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createDietPlan, createProgram, discardDraft, notifyClient, sendToClient, startNewVersion } from "../actions";

type Kind = "diet" | "program";
const noun = (k: Kind) => (k === "diet" ? "diet plan" : "program");

/** Status chip and the buttons that move a plan between draft and live. */
export function VersionBar({
  kind,
  clientId,
  id,
  status,
  liveFrom,
  liveName,
  flush,
}: {
  kind: Kind;
  clientId: string;
  id: string;
  status: "draft" | "live";
  liveFrom: string | null;
  /** When editing a draft: the version the client sees right now. */
  liveName: string | null;
  /** Saves the field being edited and waits for all saves to finish. */
  flush: () => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const unsaved = `Some changes didn't save, so nothing was sent. Check your connection and try again.`;
  const act = (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, needsSaved = false) =>
    start(async () => {
      setError(null);
      setNotice(null);
      if (needsSaved && !(await flush())) {
        setError(unsaved);
        return;
      }
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Something went wrong.");
      else if (res.message) setNotice(res.message);
      router.refresh();
    });

  return (
    <div className="flex flex-wrap items-center gap-3">
      {status === "live" ? (
        <span className="rounded-full bg-oak-sage-light/60 px-3 py-1 text-sm font-semibold">
          Live in client app{liveFrom ? ` since ${new Date(`${liveFrom}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" })}` : ""}
        </span>
      ) : (
        <span className="rounded-full bg-oak-amber-bg px-3 py-1 text-sm font-semibold text-oak-amber">
          Draft{liveName ? ` · client still sees "${liveName}"` : " · client can't see it yet"}
        </span>
      )}
      <div className="ml-auto flex flex-wrap gap-2">
        {status === "live" ? (
          <>
          <button
            type="button"
            disabled={pending}
            onClick={() => act(() => notifyClient(kind, clientId))}
            className="rounded-xl border border-oak-line bg-white px-4 py-2 font-semibold hover:bg-oak-stone disabled:opacity-60"
            title={`Emails the client that their ${noun(kind)} changed.`}
          >
            Email client about changes
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => act(() => startNewVersion(kind, id, clientId))}
            className="rounded-xl border border-oak-line bg-white px-4 py-2 font-semibold hover:bg-oak-stone disabled:opacity-60"
            title={`Copies this ${noun(kind)} into a draft. The client keeps this version until you send the new one.`}
          >
            {kind === "diet" ? "Start new version" : "Start new block"}
          </button>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (confirm(`Delete this draft ${noun(kind)}?`)) act(() => discardDraft(kind, id, clientId));
              }}
              className="rounded-xl border border-oak-line bg-white px-4 py-2 font-semibold hover:bg-oak-stone disabled:opacity-60"
            >
              Discard draft
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setError(null);
                  setNotice(null);
                  if (!(await flush())) {
                    setError("Some changes didn't save. Check your connection and try again.");
                    return;
                  }
                  const time = new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
                  setNotice(
                    `Draft saved at ${time}. ${liveName ? `The client still sees "${liveName}"` : "The client can't see it"} until you send it.`,
                  );
                })
              }
              className="rounded-xl border border-oak-olive bg-white px-4 py-2 font-semibold text-oak-olive hover:bg-oak-sage-light/30 disabled:opacity-60"
              title="Saves everything on this draft. The client doesn't see it until you send it."
            >
              Save draft
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => act(() => sendToClient(kind, id, clientId), true)}
              className="rounded-xl bg-oak-olive px-4 py-2 font-semibold text-white hover:bg-oak-olive/90 disabled:opacity-60"
            >
              {pending ? "Sending…" : "Save + send to client"}
            </button>
          </>
        )}
      </div>
      {status === "live" && (
        <p className="w-full text-sm text-oak-muted">
          You&apos;re editing the live {noun(kind)}: changes show in the client&apos;s app right away. Use
          &ldquo;Email client about changes&rdquo; to let them know.
        </p>
      )}
      {error && <p className="w-full text-sm font-medium text-oak-required">{error}</p>}
      {notice && <p className="w-full text-sm font-medium text-oak-olive">{notice}</p>}
    </div>
  );
}

export function CreateButton({ kind, clientId }: { kind: Kind; clientId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="rounded-2xl border border-dashed border-oak-line bg-white p-6">
      <p className="text-oak-muted">No {noun(kind)} yet.</p>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await (kind === "diet" ? createDietPlan(clientId) : createProgram(clientId));
            if (!res.ok) setError(res.error);
            router.refresh();
          })
        }
        className="mt-3 rounded-xl bg-oak-olive px-4 py-2 font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Creating…" : `Create ${noun(kind)}`}
      </button>
      {error && <p className="mt-2 text-sm font-medium text-oak-required">{error}</p>}
    </div>
  );
}

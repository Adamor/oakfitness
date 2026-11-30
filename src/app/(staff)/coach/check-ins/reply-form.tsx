"use client";

import Link from "next/link";
import { useActionState } from "react";
import { replyToCheckIn, type ReplyState } from "./actions";

type Reviewed = { reply: string | null; by: string | null; at: string };

/**
 * The reply box, or the reply once sent. Stays mounted while the page
 * re-renders as reviewed, so it can say whether the email went out.
 */
export function ReplyPanel({
  checkInId,
  clientId,
  clientName,
  reviewed,
}: {
  checkInId: string;
  clientId: string;
  clientName: string;
  reviewed: Reviewed | null;
}) {
  const [state, action, pending] = useActionState<ReplyState, FormData>(replyToCheckIn, {
    status: "idle",
  });

  if (reviewed) {
    return (
      <section className="space-y-3 rounded-2xl border border-oak-line bg-white p-5">
        {state.status === "done" && (
          <p
            role="status"
            className={`rounded-xl px-4 py-3 font-medium ${
              state.emailed ? "bg-oak-sage-light text-oak-ink" : "bg-oak-amber-bg text-oak-amber"
            }`}
          >
            {state.message}
          </p>
        )}
        <h2 className="text-lg font-semibold">Your reply</h2>
        <p className="whitespace-pre-line">{reviewed.reply || "—"}</p>
        <p className="text-sm text-oak-muted">
          Reviewed{reviewed.by ? ` by ${reviewed.by}` : ""} · {reviewed.at}
        </p>
      </section>
    );
  }

  return (
    <form action={action} className="rounded-2xl border border-oak-line bg-white p-5">
      <input type="hidden" name="check_in_id" value={checkInId} />
      <label htmlFor="reply" className="text-lg font-semibold">
        Reply to {clientName}
      </label>
      <textarea
        id="reply"
        name="reply"
        rows={5}
        required
        placeholder="Nice work this week. For next week…"
        className="mt-3 w-full rounded-xl border border-oak-line px-4 py-3 text-base outline-none placeholder:text-oak-muted/70 focus:border-oak-olive focus:ring-2 focus:ring-oak-olive/20"
      />
      {state.status === "error" && (
        <p role="alert" className="mt-3 rounded-xl bg-oak-amber-bg px-4 py-3 font-medium text-oak-amber">
          {state.message}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/coach/plans/${clientId}`} className="font-semibold text-oak-olive underline">
          Adjust diet or program
        </Link>
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-oak-olive px-5 py-3 text-lg font-semibold text-white hover:bg-oak-olive/90 disabled:opacity-60"
        >
          {pending ? "Sending…" : "Send reply + mark reviewed"}
        </button>
      </div>
    </form>
  );
}

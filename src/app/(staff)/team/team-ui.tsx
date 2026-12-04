"use client";

import { useActionState, useState, useTransition } from "react";
import type { Role } from "@/lib/auth";
import { assignCoach, changeRole, invitePerson, removeClient, removeStaff, sendTestReminder, type TeamState } from "./actions";

export type Person = {
  id: string;
  name: string;
  email: string;
  role: Role;
  coach_id: string | null;
  /** A second coach who works with this client too (same access). */
  assistant_coach_id: string | null;
  status: "active" | "paused" | null;
  inGym: boolean;
  /** For coaches and admins: how many clients they coach. */
  clientCount: number;
  /** For coaches and admins: how many clients they assist. */
  assistingCount: number;
};

const input =
  "w-full rounded-xl border border-oak-line bg-white px-3 py-2 text-base outline-none focus:border-oak-olive focus:ring-2 focus:ring-oak-olive/20";

export function InviteForm({ coaches }: { coaches: Person[] }) {
  const [state, action, pending] = useActionState<TeamState, FormData>(invitePerson, { status: "idle" });
  const [role, setRole] = useState<Role>("client");
  return (
    <form action={action} className="space-y-3 rounded-2xl border border-oak-line bg-white p-5">
      <div>
        <h2 className="text-xl font-bold">Add someone to the app</h2>
        <p className="text-sm text-oak-muted">They get an email with a sign-in link. Coaches see only the clients they coach or assist.</p>
      </div>
      <input type="hidden" name="role" value={role} />
      <div role="radiogroup" aria-label="Role" className="inline-grid grid-cols-3 gap-1 rounded-xl bg-oak-stone p-1">
        {(["client", "coach", "admin"] as const).map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={role === r}
            onClick={() => setRole(r)}
            className={`rounded-lg px-5 py-2 font-semibold capitalize ${role === r ? "bg-oak-ink text-white" : "text-oak-muted"}`}
          >
            {r}
          </button>
        ))}
      </div>
      <div className={`grid gap-3 ${role === "client" ? "md:grid-cols-[1fr_1.2fr_1fr]" : "md:grid-cols-2"}`}>
        <label>
          <span className="text-sm font-semibold">Name</span>
          <input name="full_name" required className={input} placeholder="Jordan Miller" />
        </label>
        <label>
          <span className="text-sm font-semibold">Email</span>
          <input name="email" type="email" required className={input} placeholder="jordan@example.com" />
        </label>
        {role === "client" && (
          <label>
            <span className="text-sm font-semibold">Coach</span>
            <select name="coach_id" className={input} defaultValue="">
              <option value="">Not assigned yet</option>
              {coaches.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-xl bg-oak-olive px-5 py-2.5 font-semibold text-white disabled:opacity-60">
          {pending ? "Adding…" : `Add ${role} and email a sign-in link`}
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

export function PersonRow({ p, coaches, isMe }: { p: Person; coaches: Person[]; isMe: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const others = coaches.filter((c) => c.id !== p.id);
  const [handover, setHandover] = useState(others.find((c) => c.role === "coach")?.id ?? others[0]?.id ?? "");
  const run = (fn: () => Promise<TeamState>) =>
    start(async () => {
      const res = await fn();
      setError(res.status === "error" ? res.message ?? "Something went wrong." : null);
    });
  const staff = p.role !== "client";
  const [typed, setTyped] = useState("");

  return (
    <tr className={`border-b border-oak-line align-middle ${pending ? "opacity-60" : ""}`}>
      <td className="px-5 py-3">
        <span className="block font-semibold">
          {p.name} {isMe && <span className="text-sm font-normal text-oak-muted">(you)</span>}
        </span>
        <span className="text-sm text-oak-muted">{p.email}</span>
        {error && !removing && <span className="block text-sm font-medium text-oak-required">{error}</span>}
      </td>
      <td className="px-3 py-3">
        <select
          aria-label={`Role for ${p.name}`}
          value={p.role}
          disabled={isMe || pending}
          onChange={(e) => {
            const role = e.target.value as Role;
            if (confirm(`Make ${p.name} ${role === "admin" ? "an admin" : `a ${role}`}?`)) run(() => changeRole(p.id, role));
          }}
          className={`${input} w-32`}
        >
          <option value="client">Client</option>
          <option value="coach">Coach</option>
          <option value="admin">Admin</option>
        </select>
      </td>
      <td className="px-3 py-3">
        {p.role === "client" ? (
          <div className="flex flex-col gap-1.5">
            <select
              aria-label={`Coach for ${p.name}`}
              value={p.coach_id ?? ""}
              disabled={pending}
              onChange={(e) => run(() => assignCoach(p.id, e.target.value || null))}
              className={`${input} w-44`}
            >
              <option value="">Not assigned</option>
              {coaches.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              aria-label={`Assistant coach for ${p.name}`}
              value={p.assistant_coach_id ?? ""}
              disabled={pending}
              onChange={(e) => run(() => assignCoach(p.id, e.target.value || null, "assistant"))}
              className={`${input} w-44 text-sm ${p.assistant_coach_id ? "" : "text-oak-muted"}`}
            >
              <option value="">No assistant</option>
              {coaches
                .filter((c) => c.id !== p.coach_id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    Assistant: {c.name}
                  </option>
                ))}
            </select>
          </div>
        ) : (
          <span className="text-oak-muted">—</span>
        )}
      </td>
      <td className="px-3 py-3 text-sm">
        {p.role === "client" ? (
          <span className={p.status === "paused" ? "text-oak-muted" : ""}>
            {p.status === "paused" ? "Paused" : "Active"} · {p.inGym ? "In the gym" : "Online"}
          </span>
        ) : (
          <span className="text-oak-muted">
            {p.clientCount} client{p.clientCount === 1 ? "" : "s"}
            {p.assistingCount > 0 && ` · assists ${p.assistingCount}`}
          </span>
        )}
      </td>
      <td className="px-3 py-3 text-right">
        {!isMe && !removing && (
          <button type="button" onClick={() => setRemoving(true)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-oak-muted hover:bg-oak-stone hover:text-oak-required">
            Remove
          </button>
        )}
        {removing && !staff && (
          <div className="ml-auto flex max-w-sm flex-col items-end gap-2 rounded-xl bg-oak-required/5 p-3 text-left">
            <p className="text-sm">
              <span className="font-semibold">Permanently delete {p.name}?</span> This removes their sign-in, every check-in and
              progress photo, their plans and their intake. It can&apos;t be undone. Download their Excel file first if you want a
              copy.
            </p>
            <label className="w-full text-sm">
              <span className="font-semibold">Type {p.name} to confirm</span>
              <input value={typed} onChange={(e) => setTyped(e.target.value)} className={`${input} mt-1`} autoComplete="off" />
            </label>
            {error && (
              <p role="alert" className="w-full rounded-lg bg-oak-required/10 px-3 py-2 text-sm font-medium text-oak-required">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <a href={`/export/${p.id}`} download className="rounded-lg border border-oak-line bg-white px-3 py-1.5 text-sm font-semibold">
                Excel copy
              </a>
              <button type="button" onClick={() => { setRemoving(false); setError(null); setTyped(""); }} disabled={pending} className="rounded-lg border border-oak-line bg-white px-3 py-1.5 text-sm font-semibold">
                Cancel
              </button>
              <button
                type="button"
                disabled={pending || typed.trim().toLowerCase() !== p.name.trim().toLowerCase()}
                onClick={() => run(() => removeClient(p.id, typed))}
                className="rounded-lg bg-oak-required px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40"
              >
                {pending ? "Deleting…" : "Delete permanently"}
              </button>
            </div>
          </div>
        )}
        {removing && staff && (
          <div className="ml-auto flex max-w-sm flex-col items-end gap-2 rounded-xl bg-oak-stone p-3 text-left">
            <p className="text-sm">
              Remove <span className="font-semibold">{p.name}</span>? They won&apos;t be able to sign in. Check-ins they reviewed and plans
              they wrote are kept.
            </p>
            {p.clientCount > 0 && (
              <label className="w-full text-sm">
                <span className="font-semibold">
                  Move their {p.clientCount} client{p.clientCount === 1 ? "" : "s"} to
                </span>
                <select value={handover} onChange={(e) => setHandover(e.target.value)} className={`${input} mt-1`}>
                  {others.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                  <option value="">Nobody for now (unassigned)</option>
                </select>
              </label>
            )}
            {error && (
              <p role="alert" className="w-full rounded-lg bg-oak-required/10 px-3 py-2 text-sm font-medium text-oak-required">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <button type="button" onClick={() => { setRemoving(false); setError(null); }} disabled={pending} className="rounded-lg border border-oak-line bg-white px-3 py-1.5 text-sm font-semibold">
                Cancel
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => removeStaff(p.id, p.clientCount > 0 ? handover || null : null))}
                className="rounded-lg bg-oak-required px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {pending ? "Removing…" : `Remove ${p.name.split(" ")[0]}`}
              </button>
            </div>
          </div>
        )}
      </td>
    </tr>
  );
}

export function TestReminderButton() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<TeamState | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setMsg(await sendTestReminder()))}
        className="rounded-xl border border-oak-line bg-white px-4 py-2 font-semibold hover:bg-oak-stone disabled:opacity-60"
      >
        {pending ? "Sending…" : "Send me a test reminder"}
      </button>
      {msg && <span className={`text-sm font-medium ${msg.status === "error" ? "text-oak-required" : "text-oak-olive"}`}>{msg.message}</span>}
    </div>
  );
}

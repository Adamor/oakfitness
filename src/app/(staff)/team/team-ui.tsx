"use client";

import { useActionState, useState, useTransition } from "react";
import type { Role } from "@/lib/auth";
import { assignCoach, changeRole, invitePerson, sendTestReminder, type TeamState } from "./actions";

export type Person = {
  id: string;
  name: string;
  email: string;
  role: Role;
  coach_id: string | null;
  status: "active" | "paused" | null;
};

const input =
  "w-full rounded-xl border border-oak-line bg-white px-3 py-2 text-base outline-none focus:border-oak-olive focus:ring-2 focus:ring-oak-olive/20";

export function InviteForm({ coaches }: { coaches: Person[] }) {
  const [state, action, pending] = useActionState<TeamState, FormData>(invitePerson, { status: "idle" });
  const [role, setRole] = useState<Role>("client");
  return (
    <form action={action} className="space-y-3 rounded-2xl border border-oak-line bg-white p-5">
      <h2 className="text-xl font-bold">Invite someone</h2>
      <div className="grid gap-3 md:grid-cols-[1fr_1.2fr_auto_1fr]">
        <label>
          <span className="text-sm font-semibold">Name</span>
          <input name="full_name" required className={input} placeholder="Jordan Miller" />
        </label>
        <label>
          <span className="text-sm font-semibold">Email</span>
          <input name="email" type="email" required className={input} placeholder="jordan@example.com" />
        </label>
        <label>
          <span className="text-sm font-semibold">Role</span>
          <select name="role" value={role} onChange={(e) => setRole(e.target.value as Role)} className={input}>
            <option value="client">Client</option>
            <option value="coach">Coach</option>
            <option value="admin">Admin</option>
          </select>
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
          {pending ? "Inviting…" : "Invite and email a sign-in link"}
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
  const run = (fn: () => Promise<TeamState>) =>
    start(async () => {
      const res = await fn();
      setError(res.status === "error" ? res.message ?? "Something went wrong." : null);
    });

  return (
    <tr className={`border-b border-oak-line align-middle ${pending ? "opacity-60" : ""}`}>
      <td className="px-5 py-3">
        <span className="block font-semibold">
          {p.name} {isMe && <span className="text-sm font-normal text-oak-muted">(you)</span>}
        </span>
        <span className="text-sm text-oak-muted">{p.email}</span>
        {error && <span className="block text-sm font-medium text-oak-required">{error}</span>}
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
        ) : (
          <span className="text-oak-muted">—</span>
        )}
      </td>
      <td className="px-3 py-3 text-sm">
        {p.role === "client" && (p.status === "paused" ? <span className="text-oak-muted">Paused</span> : <span>Active</span>)}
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

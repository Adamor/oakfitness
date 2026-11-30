"use client";

import { useActionState } from "react";
import { sendSignInLink, type SignInState } from "./actions";

const initial: SignInState = { status: "idle" };

export function SignInForm({ linkError }: { linkError: boolean }) {
  const [state, action, pending] = useActionState(sendSignInLink, initial);

  if (state.status === "sent") {
    return (
      <div className="rounded-2xl bg-oak-stone p-5">
        <p className="text-lg font-semibold">Check your email</p>
        <p className="mt-1 text-oak-muted">
          If <span className="font-medium text-oak-ink">{state.message}</span> has an Oak
          Fitness account, a sign-in link is on its way. Tap it on this device to sign in.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      {linkError && (
        <p className="rounded-xl bg-oak-amber-bg px-4 py-3 text-sm font-medium text-oak-amber">
          That sign-in link has expired or was already used. Send yourself a new one.
        </p>
      )}
      <label className="block">
        <span className="font-semibold">Email</span>
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          className="mt-2 w-full rounded-xl border border-oak-line bg-white px-4 py-3 text-base outline-none placeholder:text-oak-muted/70 focus:border-oak-olive focus:ring-2 focus:ring-oak-olive/20"
        />
      </label>
      {state.status === "error" && (
        <p className="text-sm font-medium text-oak-required">{state.message}</p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-xl bg-oak-olive px-4 py-3 font-semibold text-white transition hover:bg-oak-olive/90 disabled:opacity-60"
      >
        {pending ? "Sending…" : "Email me a sign-in link"}
      </button>
      <p className="text-sm text-oak-muted">No password needed. The link works once.</p>
    </form>
  );
}

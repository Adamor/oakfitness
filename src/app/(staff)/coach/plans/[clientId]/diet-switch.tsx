"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";

/** Turns diet coaching on or off for one client. Their diet plan is kept either way. */
export function DietSwitch({ clientId, enabled }: { clientId: string; enabled: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function toggle() {
    const next = !on;
    setOn(next);
    setError(null);
    start(async () => {
      const { error } = await createClient().from("clients").update({ diet_enabled: next }).eq("id", clientId);
      if (error) {
        setOn(!next);
        setError("Couldn't change it. You may not be this client's coach.");
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-oak-line bg-white px-5 py-4">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby="diet-switch-label"
        onClick={toggle}
        disabled={pending}
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-oak-olive" : "bg-oak-line"} disabled:opacity-60`}
      >
        <span className={`absolute top-1 size-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`} />
      </button>
      <div className="min-w-0 flex-1">
        <p id="diet-switch-label" className="font-semibold">
          Diet coaching {on ? "on" : "off"}
        </p>
        <p className="text-sm text-oak-muted">
          {on
            ? "The client sees their diet plan and food list."
            : "Programming only: the client's app hides the Diet tab and the food list. Any diet plan is kept for later."}
        </p>
      </div>
      {error && <p className="w-full text-sm font-medium text-oak-required">{error}</p>}
    </div>
  );
}

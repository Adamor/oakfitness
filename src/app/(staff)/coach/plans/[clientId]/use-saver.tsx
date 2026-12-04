"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Saves edits straight to the database as the signed-in coach (row-level
 * security decides what's allowed) and tracks a "Saving… / Saved" status.
 */
export function useSaver() {
  const supabase = useMemo(() => createClient(), []);
  const pending = useRef(0);
  const failed = useRef(false);
  const waiters = useRef<(() => void)[]>([]);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  const run = useCallback(async <T,>(work: () => PromiseLike<{ error: { message: string } | null; data?: T | null }>) => {
    pending.current++;
    setStatus("saving");
    const { error, data } = await work();
    pending.current--;
    if (error) failed.current = true;
    if (!pending.current) {
      waiters.current.splice(0).forEach((w) => w());
    }
    if (error) {
      console.error(error.message);
      setStatus("error");
      return { ok: false as const, data: undefined };
    }
    if (!pending.current) setStatus("saved");
    return { ok: true as const, data };
  }, []);

  /**
   * Saves the field being typed in (fields save when you leave them), then
   * waits for every save to finish. False if any save since the last flush failed.
   */
  const flush = useCallback(async () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    // Let the blur handlers start their saves.
    await new Promise((r) => setTimeout(r, 0));
    if (pending.current) await new Promise<void>((r) => waiters.current.push(r));
    const ok = !failed.current;
    failed.current = false;
    return ok;
  }, []);

  return { supabase, run, status, flush };
}

export function SaveStatus({ status }: { status: ReturnType<typeof useSaver>["status"] }) {
  if (status === "idle") return null;
  const text = { saving: "Saving…", saved: "All changes saved", error: "Couldn't save the last change. Check your connection and try again." }[status];
  return (
    <span role="status" className={`text-sm font-medium ${status === "error" ? "text-oak-required" : "text-oak-muted"}`}>
      {text}
    </span>
  );
}

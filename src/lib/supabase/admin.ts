import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only clients that don't act as the signed-in person.
 *
 * admin(): uses SUPABASE_SERVICE_ROLE_KEY (set in Vercel, never in code or
 * the browser). It skips row-level security, so use it only after checking
 * the caller is allowed: creating accounts from the Team screen (admins) and
 * the reminder cron job (Vercel's secret).
 */
export function adminClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  return createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** A signed-out client with the public key, for sending someone their sign-in link. */
export function publicClient(): SupabaseClient {
  return createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, flowType: "implicit" },
  });
}

export const MISSING_KEY_MESSAGE =
  "Nothing was changed: adding or removing people needs the Supabase secret key in Vercel (SUPABASE_SERVICE_ROLE_KEY for this environment), then a redeploy. See the README's Step 7 section.";

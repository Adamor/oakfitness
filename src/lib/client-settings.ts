import { cache } from "react";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ClientSettings = {
  /** Diet coaching on (off = programming only). */
  dietEnabled: boolean;
  /** Trains with their coach at the gym: the app is check-ins and history only. */
  inGym: boolean;
};

/** The signed-in client's settings, set by their coach. Cached per request. */
export const getClientSettings = cache(async (): Promise<ClientSettings> => {
  const profile = await getProfile();
  if (!profile) return { dietEnabled: true, inGym: false };
  const supabase = await createClient();
  const { data } = await supabase.from("clients").select("diet_enabled, client_type").eq("id", profile.id).maybeSingle();
  return { dietEnabled: data?.diet_enabled ?? true, inGym: data?.client_type === "in_gym" };
});

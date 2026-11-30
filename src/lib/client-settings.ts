import { cache } from "react";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Whether the signed-in client gets diet coaching (off = programming only). Cached per request. */
export const getDietEnabled = cache(async (): Promise<boolean> => {
  const profile = await getProfile();
  if (!profile) return true;
  const supabase = await createClient();
  const { data } = await supabase.from("clients").select("diet_enabled").eq("id", profile.id).maybeSingle();
  return data?.diet_enabled ?? true;
});

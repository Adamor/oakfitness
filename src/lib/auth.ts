import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "client" | "coach" | "admin";

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  role: Role;
  coach_id: string | null;
};

/** The signed-in person's profile, or null. Cached per request. */
export const getProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, coach_id")
    .eq("id", user.id)
    .single();

  return (data as Profile | null) ?? null;
});

/** Where each role lands after signing in. */
export function homeFor(role: Role) {
  return role === "client" ? "/check-in" : "/coach/check-ins";
}

/**
 * Use at the top of a layout or page. Sends people without a profile to
 * sign in, and people with the wrong role to their own home.
 * The database's row-level security is the real guard; this keeps screens tidy.
 */
export async function requireRole(...allowed: Role[]): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) redirect("/sign-in");
  if (!allowed.includes(profile.role)) redirect(homeFor(profile.role));
  return profile;
}

export function firstName(profile: Pick<Profile, "full_name" | "email">) {
  return profile.full_name?.split(" ")[0] || profile.email.split("@")[0];
}

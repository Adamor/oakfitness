import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Coach names by id. Looked up separately because embedding a profile's coach
 * (profiles → profiles) is ambiguous to Supabase's API and fails the whole query.
 */
export async function coachNames(supabase: SupabaseClient, ids: (string | null | undefined)[]) {
  const unique = [...new Set(ids.filter((id): id is string => !!id))];
  if (!unique.length) return new Map<string, string>();
  const { data, error } = await supabase.from("profiles").select("id, full_name, email").in("id", unique);
  if (error) console.error("coachNames:", error.message);
  return new Map((data ?? []).map((p) => [p.id as string, (p.full_name ?? p.email) as string]));
}

export const firstWord = (name: string | null | undefined) => name?.split(" ")[0] ?? "";

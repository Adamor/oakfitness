import type { SupabaseClient } from "@supabase/supabase-js";

export type PhotoView = { id: string; path: string; position: number; url: string | null };

/** Short-lived links to private progress photos (the bucket's rules decide who gets one). */
export async function withSignedUrls(
  supabase: SupabaseClient,
  rows: { id: string; storage_path: string; position: number }[],
  expiresIn = 60 * 60,
): Promise<PhotoView[]> {
  if (!rows.length) return [];
  const { data } = await supabase.storage
    .from("progress-photos")
    .createSignedUrls(rows.map((r) => r.storage_path), expiresIn);
  const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
  return rows.map((r) => ({
    id: r.id,
    path: r.storage_path,
    position: r.position,
    url: byPath.get(r.storage_path) ?? null,
  }));
}

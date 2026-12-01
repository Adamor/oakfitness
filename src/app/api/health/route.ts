import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/health: what this deployment is set up with, to check Vercel's
 * environment variables after a change. Public, so it never shows secret
 * values: only whether each one is set and what kind it is. The publishable
 * key is public anyway (browsers receive it), so its first characters are shown
 * to compare with Supabase → Project Settings → API Keys.
 */
export function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const kind = (key: string, modern: string) =>
    !key ? "missing" : key.startsWith(modern) ? `ok (${modern}…)` : key.startsWith("eyJ") ? "old-style key (eyJ…): replace it" : "unrecognized";
  const set = (v: string | undefined) => (v?.trim() ? "set" : "missing");

  return NextResponse.json(
    {
      environment: process.env.VERCEL_ENV ?? "local",
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
      supabase_project: url.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1] ?? (url ? "unrecognized URL" : "missing"),
      publishable_key: kind(anon, "sb_publishable_"),
      publishable_key_starts: anon.startsWith("sb_publishable_") ? `${anon.slice(0, 22)}…` : null,
      secret_key: kind(secret, "sb_secret_"),
      resend_api_key: set(process.env.RESEND_API_KEY),
      email_from: set(process.env.EMAIL_FROM),
      cron_secret: set(process.env.CRON_SECRET),
      contact_email: set(process.env.CONTACT_EMAIL),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

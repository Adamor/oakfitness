"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export type SignInState = { status: "idle" | "sent" | "error"; message?: string };

export async function sendSignInLink(
  _prev: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: "error", message: "Enter a valid email address." };
  }

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  const origin = `${proto}://${host}`;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      // Invite-only: admins add people from the Team screen (or the Supabase
      // dashboard for now). Unknown emails don't get an account.
      shouldCreateUser: false,
      emailRedirectTo: `${origin}/auth/confirm`,
    },
  });

  // Rate limits are worth telling people about. Anything else (including
  // "no such user") gets the same message, so the form doesn't reveal who has an account.
  if (error && error.status === 429) {
    return {
      status: "error",
      // Supabase limits both how often one address can ask (about a minute)
      // and how many sign-in emails the whole project sends per hour.
      message:
        "Too many sign-in emails were sent recently. Wait a few minutes (up to an hour) and try again.",
    };
  }
  // Setup or server problems (bad API key, email service down) aren't about
  // whether the address has an account, so it's safe to say so.
  if (error && (error.status === 401 || error.status === 403 || (error.status ?? 0) >= 500)) {
    console.error("signInWithOtp:", error.status, error.message);
    return {
      status: "error",
      message: "We couldn't send the email right now. Try again in a few minutes, or tell your coach.",
    };
  }
  if (error) console.error("signInWithOtp:", error.status, error.message);

  return { status: "sent", message: email };
}

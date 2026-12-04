"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireRole, type Role } from "@/lib/auth";
import { sendEmail } from "@/lib/email";
import { reminderEmail } from "@/lib/reminders";
import { MISSING_KEY_MESSAGE, adminClient, publicClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { easternDate } from "@/lib/week";

export type TeamState = { status: "idle" | "done" | "error"; message?: string };
const ROLES: Role[] = ["client", "coach", "admin"];

async function origin() {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
}

/** Creates an account with its role (and coach), then emails a sign-in link. Admins only. */
export async function invitePerson(_prev: TeamState, f: FormData): Promise<TeamState> {
  await requireRole("admin");
  const email = String(f.get("email") ?? "").trim().toLowerCase();
  const name = String(f.get("full_name") ?? "").trim();
  const role = ROLES.find((r) => r === f.get("role")) ?? "client";
  const coachId = role === "client" ? String(f.get("coach_id") ?? "") || null : null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { status: "error", message: "Enter a valid email address." };
  if (!name) return { status: "error", message: "Enter their name." };

  const admin = adminClient();
  if (!admin) return { status: "error", message: MISSING_KEY_MESSAGE };

  const created = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { full_name: name },
    // The sign-up trigger reads the role from app metadata, which only the server can set.
    app_metadata: { role },
  });
  if (created.error || !created.data.user) {
    const exists = /already|registered|exists/i.test(created.error?.message ?? "");
    if (!exists) console.error("invitePerson:", created.error?.message);
    return {
      status: "error",
      message: exists ? `${email} already has an account. Change their role or coach in the list below.` : "Couldn't create the account. Try again.",
    };
  }

  // Coach assignment and start date, as the signed-in admin (row-level security applies).
  const supabase = await createClient();
  if (coachId) await supabase.from("profiles").update({ coach_id: coachId }).eq("id", created.data.user.id);
  if (role === "client") await supabase.from("clients").update({ start_date: easternDate() }).eq("id", created.data.user.id);

  const link = await publicClient().auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${await origin()}/auth/confirm` },
  });
  revalidatePath("/team");
  if (link.error) {
    console.error("invite link:", link.error.message);
    return {
      status: "done",
      message: `Added ${name}. The sign-in email didn't go out (${link.error.status === 429 ? "email limit reached" : "email problem"}); they can request one from the sign-in page.`,
    };
  }
  return { status: "done", message: `Added ${name} and emailed them a sign-in link.` };
}

/** Changes someone's role. Admins only; not your own (so nobody locks themselves out). */
export async function changeRole(profileId: string, role: Role): Promise<TeamState> {
  const me = await requireRole("admin");
  if (profileId === me.id) return { status: "error", message: "You can't change your own role." };
  if (!ROLES.includes(role)) return { status: "error", message: "Unknown role." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ role, ...(role === "client" ? {} : { coach_id: null, assistant_coach_id: null }) })
    .eq("id", profileId);
  if (error) {
    console.error("changeRole:", error.message);
    return { status: "error", message: "Couldn't change the role." };
  }
  revalidatePath("/team");
  return { status: "done" };
}

/**
 * Assigns (or removes) a client's main or assistant coach. Admins only.
 * One person can't be both: making the assistant the main coach clears the
 * assistant, and the reverse is refused.
 */
export async function assignCoach(
  clientId: string,
  coachId: string | null,
  which: "main" | "assistant" = "main",
): Promise<TeamState> {
  await requireRole("admin");
  const supabase = await createClient();
  const { data: client } = await supabase
    .from("profiles")
    .select("coach_id, assistant_coach_id")
    .eq("id", clientId)
    .eq("role", "client")
    .maybeSingle();
  if (!client) return { status: "error", message: "That client isn't in the app any more." };

  let patch: { coach_id?: string | null; assistant_coach_id?: string | null };
  if (which === "assistant") {
    if (coachId && coachId === client.coach_id) return { status: "error", message: "That's already their main coach." };
    patch = { assistant_coach_id: coachId };
  } else {
    patch = { coach_id: coachId, ...(coachId && coachId === client.assistant_coach_id ? { assistant_coach_id: null } : {}) };
  }
  const { error } = await supabase.from("profiles").update(patch).eq("id", clientId).eq("role", "client");
  if (error) {
    console.error("assignCoach:", error.message);
    return { status: "error", message: "Couldn't change the coach." };
  }
  revalidatePath("/team");
  revalidatePath("/coach/clients");
  return { status: "done" };
}

/** Sends the reminder email to the signed-in admin, to see what clients get. */
export async function sendTestReminder(): Promise<TeamState> {
  const me = await requireRole("admin");
  const res = await sendEmail({ to: me.email, ...reminderEmail(me.full_name ?? me.email, `${await origin()}/check-in`) });
  return res.sent
    ? { status: "done", message: `Sent a test reminder to ${me.email}.` }
    : { status: "error", message: res.reason };
}

/**
 * Removes a coach or admin from the app. Their clients move to `newCoachId`
 * first (or are left unassigned if null), then their sign-in account is
 * deleted, so they can't sign in again. Check-ins they reviewed and plans
 * they wrote are kept. Admins only; not yourself.
 */
export async function removeStaff(profileId: string, newCoachId: string | null): Promise<TeamState> {
  const me = await requireRole("admin");
  if (profileId === me.id) return { status: "error", message: "You can't remove yourself." };
  if (newCoachId === profileId) return { status: "error", message: "Pick someone else to take over their clients." };

  const supabase = await createClient();
  const { data: person } = await supabase.from("profiles").select("id, role, full_name, email").eq("id", profileId).maybeSingle();
  if (!person) return { status: "error", message: "That person isn't on the team any more." };
  if (person.role === "client") return { status: "error", message: "Only coaches and admins can be removed here." };

  const admin = adminClient();
  if (!admin) return { status: "error", message: MISSING_KEY_MESSAGE };

  if (newCoachId) {
    const { data: next } = await supabase.from("profiles").select("role").eq("id", newCoachId).maybeSingle();
    if (!next || next.role === "client") return { status: "error", message: "Their clients can only move to a coach or admin." };
  }
  // Hand over their clients first (as the signed-in admin). Where the new
  // coach was already the assistant, they become the main coach instead.
  if (newCoachId) {
    const clash = await supabase
      .from("profiles")
      .update({ assistant_coach_id: null })
      .eq("coach_id", profileId)
      .eq("assistant_coach_id", newCoachId);
    if (clash.error) {
      console.error("removeStaff assistant clash:", clash.error.message);
      return { status: "error", message: "Couldn't move their clients, so nothing was removed." };
    }
  }
  const moved = await supabase
    .from("profiles")
    .update({ coach_id: newCoachId })
    .eq("coach_id", profileId)
    .eq("role", "client")
    .select("id");
  if (moved.error) {
    console.error("removeStaff handover:", moved.error.message);
    return { status: "error", message: "Couldn't move their clients, so nothing was removed." };
  }

  const { error } = await admin.auth.admin.deleteUser(profileId);
  if (error) {
    console.error("removeStaff:", error.message);
    return { status: "error", message: `Moved their clients, but Supabase wouldn't remove the account: ${error.message}` };
  }
  revalidatePath("/team");
  revalidatePath("/coach/clients");
  const n = moved.data?.length ?? 0;
  const name = person.full_name ?? person.email;
  return {
    status: "done",
    message: `Removed ${name}.${n ? ` ${n} client${n > 1 ? "s" : ""} ${newCoachId ? "moved to their new coach" : "now have no coach"}.` : ""}`,
  };
}

/**
 * Permanently deletes a client who has left and asked (SPEC.md privacy): their
 * progress photo files first, then their account, which removes their
 * profile, check-ins, photo records, plans, programs and intake with it.
 * Admins only. The admin must type the client's name to confirm.
 */
export async function removeClient(profileId: string, typedName: string): Promise<TeamState> {
  await requireRole("admin");
  const supabase = await createClient();
  const { data: person } = await supabase.from("profiles").select("id, role, full_name, email").eq("id", profileId).maybeSingle();
  if (!person) return { status: "error", message: "That client isn't in the app any more." };
  if (person.role !== "client") return { status: "error", message: "Use Remove on coaches and admins instead." };
  const name = (person.full_name ?? person.email).trim();
  if (typedName.trim().toLowerCase() !== name.toLowerCase()) {
    return { status: "error", message: `Type ${name} exactly to confirm.` };
  }

  const admin = adminClient();
  if (!admin) return { status: "error", message: MISSING_KEY_MESSAGE };

  // Photo files live at <client id>/<check-in id>/<file>; the database
  // doesn't delete files, so remove them here first.
  const bucket = admin.storage.from("progress-photos");
  const paths: string[] = [];
  const top = await bucket.list(profileId, { limit: 1000 });
  if (top.error) {
    console.error("removeClient list:", top.error.message);
    return { status: "error", message: "Couldn't read their photos, so nothing was deleted. Try again." };
  }
  for (const entry of top.data ?? []) {
    if (entry.id) {
      paths.push(`${profileId}/${entry.name}`);
      continue;
    }
    const inner = await bucket.list(`${profileId}/${entry.name}`, { limit: 1000 });
    for (const f of inner.data ?? []) if (f.id) paths.push(`${profileId}/${entry.name}/${f.name}`);
  }
  for (let i = 0; i < paths.length; i += 100) {
    const res = await bucket.remove(paths.slice(i, i + 100));
    if (res.error) {
      console.error("removeClient photos:", res.error.message);
      return { status: "error", message: "Couldn't delete all their photos, so their account was kept. Try again." };
    }
  }

  const { error } = await admin.auth.admin.deleteUser(profileId);
  if (error) {
    console.error("removeClient:", error.message);
    return { status: "error", message: `Deleted their photos, but Supabase wouldn't remove the account: ${error.message}` };
  }
  revalidatePath("/team");
  revalidatePath("/coach/clients");
  revalidatePath("/coach/check-ins");
  return {
    status: "done",
    message: `Deleted ${name}: account, check-ins, plans and ${paths.length} photo${paths.length === 1 ? "" : "s"}.`,
  };
}

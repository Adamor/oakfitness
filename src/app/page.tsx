import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { SignOutButton } from "@/components/sign-out-button";
import { getProfile, homeFor } from "@/lib/auth";

/** Sends each signed-in person to the home screen for their role. */
export default async function Home() {
  const profile = await getProfile();
  if (profile) redirect(homeFor(profile.role));

  // Signed in, but no profile row: the database migration hasn't been applied,
  // or the account was created before it was.
  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-3xl border border-oak-line bg-white p-7">
        <Logo className="h-12 w-auto" />
        <h1 className="mt-6 text-2xl font-bold">Your account isn&apos;t set up yet</h1>
        <p className="mt-2 text-oak-muted">
          You&apos;re signed in, but there&apos;s no Oak Fitness profile for you. Ask your
          coach or an admin to finish setting up your account.
        </p>
        <div className="mt-6">
          <SignOutButton />
        </div>
      </div>
    </main>
  );
}

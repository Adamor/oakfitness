import type { Metadata } from "next";
import { ClientHeader } from "@/components/client-header";
import { ComingSoon } from "@/components/coming-soon";
import { SignOutButton } from "@/components/sign-out-button";
import { firstName, getProfile } from "@/lib/auth";

export const metadata: Metadata = { title: "Weekly check-in" };

export default async function CheckInPage() {
  const profile = (await getProfile())!;
  return (
    <>
      <ClientHeader
        title={`Hi, ${firstName(profile)}`}
        subtitle="Your weekly check-in"
        aside={
          <span className="rounded-full bg-oak-amber-bg px-4 py-2 font-semibold text-oak-amber">
            Due Sunday
          </span>
        }
      />
      <main className="mx-auto max-w-xl space-y-4 px-4 py-5">
        <ComingSoon step={4}>
          The weekly check-in form: goals, weight, strength and energy, supplements,
          deviations and up to 15 progress photos.
        </ComingSoon>
        <SignOutButton />
      </main>
    </>
  );
}

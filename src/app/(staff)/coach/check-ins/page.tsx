import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";
import { StaffPageTitle } from "@/components/staff-page";
import { firstName, getProfile } from "@/lib/auth";

export const metadata: Metadata = { title: "Check-ins" };

export default async function CoachCheckInsPage() {
  const profile = (await getProfile())!;
  return (
    <>
      <StaffPageTitle
        title="This week's check-ins"
        subtitle={`Signed in as ${firstName(profile)} · ${profile.role}`}
      />
      <ComingSoon step={4}>
        The review queue: who&apos;s sent a check-in, Goal change and Deviation flags, the
        weight trend, and replying to mark it reviewed.
      </ComingSoon>
    </>
  );
}

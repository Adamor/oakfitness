import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";
import { StaffPageTitle } from "@/components/staff-page";

export const metadata: Metadata = { title: "Clients" };

export default function CoachClientsPage() {
  return (
    <>
      <StaffPageTitle title="Clients" />
      <ComingSoon step={7}>
        Your clients, their last check-in, and who&apos;s missing this week. Intake lives here
        too.
      </ComingSoon>
    </>
  );
}

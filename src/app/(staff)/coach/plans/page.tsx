import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";
import { StaffPageTitle } from "@/components/staff-page";

export const metadata: Metadata = { title: "Plans" };

export default function CoachPlansPage() {
  return (
    <>
      <StaffPageTitle title="Plans" />
      <ComingSoon step={5}>
        The plan builder: diet by day type, the 10-week program, and Export to Excel.
      </ComingSoon>
    </>
  );
}

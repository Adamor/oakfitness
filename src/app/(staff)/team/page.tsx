import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";
import { StaffPageTitle } from "@/components/staff-page";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  await requireRole("admin");
  return (
    <>
      <StaffPageTitle title="Team" subtitle="Admins only" />
      <ComingSoon step={7}>Invite clients and staff, and assign each client a coach.</ComingSoon>
    </>
  );
}

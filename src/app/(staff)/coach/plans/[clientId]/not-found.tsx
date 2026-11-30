import Link from "next/link";
import { StaffPageTitle } from "@/components/staff-page";

export default function PlanNotFound() {
  return (
    <>
      <StaffPageTitle title="Client not found" />
      <p className="rounded-2xl border border-oak-line bg-white p-6 text-oak-muted">
        This client doesn&apos;t exist, or isn&apos;t one of yours.
      </p>
      <Link href="/coach/plans" className="mt-6 inline-block font-semibold text-oak-olive underline">
        All plans
      </Link>
    </>
  );
}

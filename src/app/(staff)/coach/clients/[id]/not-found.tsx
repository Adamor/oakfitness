import Link from "next/link";
import { StaffPageTitle } from "@/components/staff-page";

/** Shown for a client who doesn't exist or isn't assigned to this coach. */
export default function ClientNotFound() {
  return (
    <>
      <StaffPageTitle title="Client not found" />
      <p className="rounded-2xl border border-oak-line bg-white p-6 text-oak-muted">
        This client doesn&apos;t exist, or isn&apos;t one of yours.
      </p>
      <Link href="/coach/clients" className="mt-6 inline-block font-semibold text-oak-olive underline">
        All clients
      </Link>
    </>
  );
}

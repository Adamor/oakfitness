import Link from "next/link";
import { ClientHeader } from "@/components/client-header";

/** Shown for a check-in that doesn't exist or belongs to someone else. */
export default function CheckInNotFound() {
  return (
    <>
      <ClientHeader title="Check-in not found" />
      <main className="mx-auto max-w-xl space-y-4 px-4 py-5">
        <p className="rounded-2xl border border-oak-line bg-white p-6 text-oak-muted">
          This check-in doesn&apos;t exist, or it isn&apos;t yours to see.
        </p>
        <Link href="/history" className="inline-block font-semibold text-oak-olive underline">
          Back to history
        </Link>
      </main>
    </>
  );
}

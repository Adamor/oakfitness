import type { Metadata } from "next";
import { ClientHeader } from "@/components/client-header";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Check-in history" };

export default function HistoryPage() {
  return (
    <>
      <ClientHeader title="History" subtitle="Past check-ins and coach replies" />
      <main className="mx-auto max-w-xl px-4 py-5">
        <ComingSoon step={7}>Every check-in you&apos;ve sent and your coach&apos;s reply.</ComingSoon>
      </main>
    </>
  );
}

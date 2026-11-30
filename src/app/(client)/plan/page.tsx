import type { Metadata } from "next";
import { ClientHeader } from "@/components/client-header";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "My plan" };

export default function PlanPage() {
  return (
    <>
      <ClientHeader title="My plan" subtitle="Diet and program from your coach" />
      <main className="mx-auto max-w-xl px-4 py-5">
        <ComingSoon step={5}>
          Your diet by day type, your program by day, logging your sets, and downloading
          your plan as an Excel file.
        </ComingSoon>
      </main>
    </>
  );
}

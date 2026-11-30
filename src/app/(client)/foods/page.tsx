import type { Metadata } from "next";
import { ClientHeader } from "@/components/client-header";
import { ComingSoon } from "@/components/coming-soon";
import { redirect } from "next/navigation";
import { getDietEnabled } from "@/lib/client-settings";

export const metadata: Metadata = { title: "Food list" };

export default async function FoodsPage() {
  // Programming-only clients have no food list.
  if (!(await getDietEnabled())) redirect("/plan");
  return (
    <>
      <ClientHeader title="Food list" subtitle="Approved foods by group" />
      <main className="mx-auto max-w-xl px-4 py-5">
        <ComingSoon step={7}>
          Foods to use freely, use sparingly, avoid, and save for high days.
        </ComingSoon>
      </main>
    </>
  );
}

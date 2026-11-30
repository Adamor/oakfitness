import { ClientTabBar } from "@/components/client-tab-bar";
import { requireRole } from "@/lib/auth";
import { getDietEnabled } from "@/lib/client-settings";

export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  await requireRole("client");
  const dietEnabled = await getDietEnabled();
  return (
    <div className="min-h-dvh pb-28">
      {children}
      <ClientTabBar showFoods={dietEnabled} />
    </div>
  );
}

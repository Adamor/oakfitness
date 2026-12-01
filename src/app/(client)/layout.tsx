import { ClientTabBar } from "@/components/client-tab-bar";
import { requireRole } from "@/lib/auth";
import { getClientSettings } from "@/lib/client-settings";

export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  await requireRole("client");
  const { dietEnabled, inGym } = await getClientSettings();
  return (
    <div className="min-h-dvh pb-28">
      {children}
      <ClientTabBar showFoods={dietEnabled && !inGym} showPlan={!inGym} />
    </div>
  );
}

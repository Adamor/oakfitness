import { ClientTabBar } from "@/components/client-tab-bar";
import { requireRole } from "@/lib/auth";

export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  await requireRole("client");
  return (
    <div className="min-h-dvh pb-28">
      {children}
      <ClientTabBar />
    </div>
  );
}

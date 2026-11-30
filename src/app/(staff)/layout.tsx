import { StaffNav } from "@/components/staff-nav";
import { firstName, requireRole } from "@/lib/auth";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole("coach", "admin");
  return (
    <div className="min-h-dvh">
      <StaffNav
        isAdmin={profile.role === "admin"}
        initial={firstName(profile).charAt(0).toUpperCase()}
      />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">{children}</main>
    </div>
  );
}

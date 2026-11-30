"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "./logo";

type Props = { isAdmin: boolean; initial: string };

/** Dark top nav for coaches and admins, as on the "Coach · …" canvas screens. */
export function StaffNav({ isAdmin, initial }: Props) {
  const pathname = usePathname();
  const links = [
    { href: "/coach/check-ins", label: "Check-ins" },
    { href: "/coach/clients", label: "Clients" },
    { href: "/coach/plans", label: "Plans" },
    ...(isAdmin ? [{ href: "/team", label: "Team" }] : []),
  ];

  return (
    <header className="bg-oak-ink text-white">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:gap-6 sm:px-8">
        <Link href="/" className="shrink-0">
          <Logo onDark className="h-9 w-auto" />
        </Link>
        <nav className="flex flex-1 gap-1 overflow-x-auto">
          {links.map(({ href, label }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`rounded-lg px-3 py-2 font-medium whitespace-nowrap sm:px-4 ${
                  active ? "bg-oak-sage text-oak-ink" : "text-white/90 hover:bg-white/10"
                }`}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        <details className="relative">
          <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-full bg-oak-sage font-semibold text-oak-ink">
            {initial}
          </summary>
          <div className="absolute right-0 z-20 mt-2 rounded-xl bg-white p-2 text-oak-ink shadow-lg">
            <form action="/auth/sign-out" method="post">
              <button
                type="submit"
                className="rounded-lg px-4 py-2 whitespace-nowrap hover:bg-oak-stone"
              >
                Sign out
              </button>
            </form>
          </div>
        </details>
      </div>
    </header>
  );
}

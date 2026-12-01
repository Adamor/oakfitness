"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/check-in", label: "Check-in", icon: CheckIcon },
  { href: "/plan", label: "My plan", icon: ListIcon },
  { href: "/history", label: "History", icon: ClockIcon },
  { href: "/foods", label: "Food list", icon: LeafIcon },
];

/** Bottom tab bar for clients, as on the "Client · …" canvas screens. */
export function ClientTabBar({ showFoods = true, showPlan = true }: { showFoods?: boolean; showPlan?: boolean }) {
  const pathname = usePathname();
  // Programming-only clients have no food list; in-gym clients only check in.
  const shown = tabs.filter((t) => (t.href !== "/foods" || showFoods) && (t.href !== "/plan" || showPlan));
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-oak-line bg-white pb-[env(safe-area-inset-bottom)]">
      <ul className={`mx-auto grid max-w-xl ${({ 2: "grid-cols-2", 3: "grid-cols-3", 4: "grid-cols-4" } as Record<number, string>)[shown.length] ?? "grid-cols-4"}`}>
        {shown.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center gap-1 py-3 text-sm ${
                  active ? "font-semibold text-oak-olive" : "text-oak-muted"
                }`}
              >
                <Icon />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

const iconProps = {
  width: 22,
  height: 22,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

function CheckIcon() {
  return (
    <svg {...iconProps}>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 2.5h6M9 13l2 2 4-4" />
    </svg>
  );
}
function ListIcon() {
  return (
    <svg {...iconProps}>
      <path d="M4 7h16M4 12h16M4 17h10" />
    </svg>
  );
}
function ClockIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  );
}
function LeafIcon() {
  return (
    <svg {...iconProps}>
      <path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14Z" />
      <path d="M5 19 13 11" />
    </svg>
  );
}

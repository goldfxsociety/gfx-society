"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, GraduationCap, BookOpen, Users, LayoutDashboard } from "lucide-react";
import { cn } from "cn";

// linkedOnly: Academy and Progress are Linked-only routes (ACCM-first gate spec §1, AC1). Guests, Explorers and
// pending-request users never see them, so the only way in stays the home gold → /accm (QA PR85 P2-1).
export const NAV_ITEMS = [
  { href: "/", label: "Home", icon: Home, linkedOnly: false },
  { href: "/academy", label: "Academy", icon: GraduationCap, linkedOnly: true },
  { href: "/resources", label: "Resources", icon: BookOpen, linkedOnly: false },
  { href: "/community", label: "Community", icon: Users, linkedOnly: false },
  // "Progress" (was "Dashboard"): clearer for logged-out visitors (UX audit #10).
  { href: "/dashboard", label: "Progress", icon: LayoutDashboard, linkedOnly: true },
];

/** `linked` comes from the server (BottomNavGate → my_membership()); the default is the non-Linked nav. */
export function BottomNav({ linked = false }: { linked?: boolean }) {
  const pathname = usePathname();

  return (
    <nav data-global-bottom-nav className="sticky bottom-0 z-20 border-t border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-2xl items-stretch justify-between px-2">
        {NAV_ITEMS.filter((item) => linked || !item.linkedOnly).map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-1 flex-col items-center gap-0.5 px-2 py-2 text-[11px] font-medium transition-colors",
                active ? "text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon className="size-5" />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

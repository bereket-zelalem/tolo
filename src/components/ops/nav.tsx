"use client";

import { LayoutDashboard, MessageSquareText, Package, Radio, SlidersHorizontal, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui";

const ITEMS = [
  { href: "/ops", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/ops/dispatch", label: "Dispatch", icon: Radio },
  { href: "/ops/orders", label: "Orders", icon: Package },
  { href: "/ops/fleet", label: "Fleet", icon: Users },
  { href: "/ops/pricing", label: "Pricing", icon: SlidersHorizontal },
  { href: "/ops/messages", label: "SMS log", icon: MessageSquareText },
];

export function OpsNav({ waiting }: { waiting: number }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col">
      {ITEMS.map(({ href, label, icon: Icon, exact }) => {
        const active = exact ? path === href : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={cx(
              "flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors",
              active ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white",
            )}
          >
            <Icon className="size-4" />
            {label}
            {href === "/ops/dispatch" && waiting > 0 && (
              <span className="ml-auto rounded-full bg-sun px-1.5 text-[11px] font-semibold text-ink tabular">{waiting}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

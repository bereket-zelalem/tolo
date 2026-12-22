import { io } from "next/cache";
import { LogOut } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { logoutEverywhere } from "@/app/actions/auth";
import { OpsNav } from "@/components/ops/nav";
import { Logo } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: { default: "Operations", template: "%s · Tolo Ops" } };

async function Sidebar() {
  await io();
  const user = await requireStaff();
  const { n } = db().prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'placed'").get() as { n: number };
  return (
    <>
      <OpsNav waiting={n} />
      <div className="mt-auto hidden items-center gap-3 border-t border-white/10 pt-4 md:flex">
        <span className="grid size-8 place-items-center rounded-full bg-white/10 text-xs font-semibold text-white">
          {user.name.split(" ").map((p) => p[0]).join("").slice(0, 2)}
        </span>
        <span className="min-w-0 flex-1 text-xs leading-tight">
          <span className="block truncate text-white">{user.name}</span>
          <span className="block capitalize text-white/50">{user.role}</span>
        </span>
        <form action={logoutEverywhere}>
          <button className="grid size-8 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white" aria-label="Sign out">
            <LogOut className="size-4" />
          </button>
        </form>
      </div>
    </>
  );
}

export default function OpsLayout({ children }: LayoutProps<"/ops">) {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-4 bg-ink px-3 py-4 md:sticky md:top-0 md:h-dvh md:w-56">
        <Link href="/ops" className="flex items-center gap-2 px-2">
          <Logo light />
          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white/70">Ops</span>
        </Link>
        <Suspense fallback={null}>
          <Sidebar />
        </Suspense>
      </aside>
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}

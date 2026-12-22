import { io } from "next/cache";
import { LogOut } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { logout } from "@/app/actions/rider";
import { Logo, Skeleton } from "@/components/ui";
import { requireRider } from "@/lib/auth";

export const metadata: Metadata = { title: "Rider" };

async function RiderBar() {
  await io();
  const { driver } = await requireRider();
  return (
    <div className="flex items-center gap-3">
      <span className="text-right text-xs leading-tight">
        <span className="block font-medium text-ink">{driver.name}</span>
        <span className="block font-mono text-muted">{driver.plate}</span>
      </span>
      <form action={logout}>
        <button className="grid size-9 place-items-center rounded-full text-ink-2 hover:bg-black/5" aria-label="Sign out">
          <LogOut className="size-4" />
        </button>
      </form>
    </div>
  );
}

export default function RiderLayout({ children }: LayoutProps<"/rider">) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col">
      <header className="sticky top-0 z-[1000] flex h-14 items-center justify-between border-b border-line bg-paper/90 px-4 backdrop-blur">
        <Link href="/rider" className="flex items-center gap-2">
          <Logo />
          <span className="rounded-md bg-ink px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">Rider</span>
        </Link>
        <Suspense fallback={<Skeleton className="h-8 w-28" />}>
          <RiderBar />
        </Suspense>
      </header>
      <main className="flex-1 px-4 py-5">{children}</main>
    </div>
  );
}

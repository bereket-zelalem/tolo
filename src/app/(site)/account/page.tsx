import { io } from "next/cache";
import { ArrowRight, ArrowDownLeft, ArrowUpRight, LogOut } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { customerSignOut } from "@/app/actions/account";
import { AccountSignIn } from "@/components/site/account-signin";
import { PlacesManager } from "@/components/site/places-manager";
import { buttonClass, Card, Skeleton, StatusBadge, VehicleIcon } from "@/components/ui";
import { currentCustomer, customerOrders, customerStats, listPlaces } from "@/lib/customers";
import { displayPhone, formatBirr, formatDateTime } from "@/lib/format";
import { ACTIVE_STATUSES } from "@/lib/types";

export const metadata: Metadata = { title: "My account" };

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-10"><Skeleton className="h-96" /></div>}>
      <Account searchParams={searchParams} />
    </Suspense>
  );
}

async function Account({ searchParams }: { searchParams: PageProps<"/account">["searchParams"] }) {
  await io();
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") ? sp.next : "/account";
  const customer = await currentCustomer();

  if (!customer) {
    return (
      <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-12 md:grid-cols-2 md:py-20">
        <div className="order-2 md:order-1">
          <h1 className="text-3xl font-semibold tracking-tight">Sign in to Tolo</h1>
          <p className="mt-2 text-muted">See every delivery you&apos;ve sent or are expecting, rebook in a tap, and keep home and work saved.</p>
          <Card className="mt-6 p-6">
            <AccountSignIn next={next} />
          </Card>
        </div>
        <div className="order-1 grid place-items-center md:order-2">
          <Image src="/art/customer.webp" alt="" width={313} height={720} className="h-64 w-auto md:h-[420px]" priority />
        </div>
      </div>
    );
  }

  const orders = customerOrders(customer.phone);
  const active = orders.filter((o) => ACTIVE_STATUSES.includes(o.status) || o.status === "pending_payment");
  const past = orders.filter((o) => !active.includes(o));
  const stats = customerStats(customer.phone);
  const places = listPlaces(customer.id);
  const firstName = customer.name.split(" ")[0] || "there";

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{displayPhone(customer.phone)}</p>
          <h1 className="text-3xl font-semibold tracking-tight">Selam, {firstName}</h1>
        </div>
        <div className="flex gap-2">
          <Link href="/send" className={buttonClass("primary")}>
            New delivery <ArrowRight className="size-4" />
          </Link>
          <form action={customerSignOut}>
            <button className={buttonClass("secondary")}>
              <LogOut className="size-4" /> Sign out
            </button>
          </form>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3">
        <Stat label="Deliveries" value={String(stats.orders)} />
        <Stat label="Completed" value={String(stats.delivered)} />
        <Stat label="Spent" value={formatBirr(stats.spent)} />
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-8">
          <section>
            <h2 className="mb-3 font-semibold">On the way</h2>
            {active.length === 0 ? (
              <Card className="flex items-center gap-4 p-5">
                <Image src="/art/parcel.webp" alt="" width={638} height={720} className="h-16 w-auto" />
                <div className="flex-1">
                  <p className="font-medium">Nothing on the move right now</p>
                  <p className="text-sm text-muted">Book a rider and they&apos;ll be at your door in minutes.</p>
                </div>
              </Card>
            ) : (
              <div className="space-y-2">{active.map((o) => <OrderRow key={o.id} o={o} />)}</div>
            )}
          </section>
          <section>
            <h2 className="mb-3 font-semibold">History</h2>
            {past.length === 0 ? (
              <Card className="px-5 py-8 text-center text-sm text-muted">Your finished deliveries will show here.</Card>
            ) : (
              <div className="space-y-2">{past.map((o) => <OrderRow key={o.id} o={o} />)}</div>
            )}
          </section>
        </div>
        <aside>
          <h2 className="mb-3 font-semibold">Saved places</h2>
          <PlacesManager places={places} />
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular">{value}</p>
    </Card>
  );
}

function OrderRow({ o }: { o: ReturnType<typeof customerOrders>[number] }) {
  return (
    <Link href={`/track/${o.code}`} className="block">
      <Card className="flex items-center gap-4 p-4 transition hover:border-ink/20 hover:shadow-sm">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-paper">
          <VehicleIcon cls={o.vehicleClass} className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {o.direction === "sent" ? <ArrowUpRight className="size-3.5 text-muted" /> : <ArrowDownLeft className="size-3.5 text-brand" />}
            <p className="truncate text-sm font-medium">
              {o.pickup.label} → {o.dropoff.label}
            </p>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted">
            {o.direction === "incoming" ? `From ${o.senderName} · ` : ""}
            {o.itemDescription} · {formatDateTime(o.createdAt)}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <StatusBadge status={o.status} />
          <span className="text-xs tabular text-muted">{formatBirr(o.price)}</span>
        </div>
      </Card>
    </Link>
  );
}

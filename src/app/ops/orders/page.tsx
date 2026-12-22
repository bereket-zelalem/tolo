import { io } from "next/cache";
import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/ops/kit";
import { buttonClass, Card, cx, EmptyState, Input, Select, Skeleton, StatusBadge, VEHICLE_LABEL, VehicleIcon } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { displayPhone, formatBirr, formatDateTime, formatKm } from "@/lib/format";
import { listOrders, type OrderFilter } from "@/lib/orders";
import { PAYMENT_LABELS } from "@/lib/payments";
import { ORDER_STATUSES, VEHICLE_CLASSES, type OrderStatus, type VehicleClass } from "@/lib/types";

export const metadata: Metadata = { title: "Orders" };

const PAGE = 30;
const TABS: Array<[OrderFilter["status"], string]> = [
  ["all", "All"],
  ["active", "Active"],
  ["placed", "Needs rider"],
  ["pending_payment", "Awaiting payment"],
  ["delivered", "Delivered"],
  ["cancelled", "Cancelled"],
];

export default function OrdersPage({ searchParams }: PageProps<"/ops/orders">) {
  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-[600px]" /></div>}>
      <Orders searchParams={searchParams} />
    </Suspense>
  );
}

async function Orders({ searchParams }: Pick<PageProps<"/ops/orders">, "searchParams">) {
  await io();
  await requireStaff();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const status = (["all", "active", ...ORDER_STATUSES] as string[]).includes(str("status")) ? (str("status") as OrderFilter["status"]) : "all";
  const vehicleClass = VEHICLE_CLASSES.includes(str("vehicle") as VehicleClass) ? (str("vehicle") as VehicleClass) : undefined;
  const q = str("q");
  const page = Math.max(1, Number(str("page")) || 1);
  const { orders, total } = listOrders({ status, vehicleClass, q, limit: PAGE, offset: (page - 1) * PAGE });
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const href = (patch: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { status, vehicle: vehicleClass, q, page: undefined as number | undefined, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v && v !== "all") p.set(k, String(v));
    const s = p.toString();
    return `/ops/orders${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Orders" subtitle={`${total.toLocaleString()} order${total === 1 ? "" : "s"}`} />
      <div className="space-y-4 p-6">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-card p-1 text-sm">
            {TABS.map(([s, label]) => (
              <Link key={s} href={href({ status: s })} className={cx("rounded-lg px-3 py-1.5", status === s ? "bg-ink text-white" : "text-ink-2 hover:bg-black/5")}>
                {label}
              </Link>
            ))}
          </div>
          <form className="ml-auto flex gap-2" action="/ops/orders">
            {status !== "all" && <input type="hidden" name="status" value={status} />}
            <Select name="vehicle" defaultValue={vehicleClass ?? ""} className="h-10 w-36 text-sm">
              <option value="">All vehicles</option>
              {VEHICLE_CLASSES.map((v) => (
                <option key={v} value={v}>{VEHICLE_LABEL[v]}</option>
              ))}
            </Select>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input name="q" defaultValue={q} placeholder="Code, name, phone, item" className="h-10 w-64 pl-9 text-sm" />
            </div>
            <button className={buttonClass("secondary")}>Filter</button>
          </form>
        </div>

        <Card className="overflow-hidden">
          {orders.length === 0 ? (
            <EmptyState title="No orders match" body="Try another status or search term." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-sm">
                <thead className="border-b border-line bg-paper/60 text-left text-xs text-muted">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Order</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Route</th>
                    <th className="px-4 py-2.5 font-medium">Customer</th>
                    <th className="px-4 py-2.5 font-medium">Payment</th>
                    <th className="px-4 py-2.5 text-right font-medium">Price</th>
                    <th className="px-4 py-2.5 font-medium">Placed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {orders.map((o) => (
                    <tr key={o.id} className="hover:bg-paper/50">
                      <td className="px-4 py-2.5">
                        <Link href={`/ops/orders/${o.code}`} className="flex items-center gap-2 whitespace-nowrap font-mono text-xs font-medium hover:underline">
                          <VehicleIcon cls={o.vehicleClass} className="size-4 text-ink-2" /> {o.code}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5"><StatusBadge status={o.status as OrderStatus} /></td>
                      <td className="max-w-64 px-4 py-2.5">
                        <span className="block truncate">{o.pickup.label} → {o.dropoff.label}</span>
                        <span className="block truncate text-xs text-muted">{o.itemDescription} · {formatKm(o.distanceKm)}</span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="block">{o.senderName}</span>
                        <span className="block whitespace-nowrap text-xs text-muted">{displayPhone(o.senderPhone)}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-ink-2">
                        {PAYMENT_LABELS[o.paymentMethod].split(" (")[0]}
                        <span className={cx("block text-xs", o.paymentStatus === "paid" ? "text-brand-ink" : "text-muted")}>{o.paymentStatus}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-right tabular">{formatBirr(o.price)}</td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-ink-2">{formatDateTime(o.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {pages > 1 && (
          <div className="flex items-center justify-between text-sm text-muted">
            <span>Page {page} of {pages}</span>
            <div className="flex gap-2">
              {page > 1 && <Link href={href({ page: page - 1 })} className={buttonClass("secondary", "sm")}>Previous</Link>}
              {page < pages && <Link href={href({ page: page + 1 })} className={buttonClass("secondary", "sm")}>Next</Link>}
            </div>
          </div>
        )}
      </div>
    </>
  );
}

import { io } from "next/cache";
import { CheckCircle2, ChevronRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { LocationReporter, OnlineToggle } from "@/components/rider/controls";
import { Badge, Card, EmptyState, Skeleton, StatusBadge } from "@/components/ui";
import { requireRider } from "@/lib/auth";
import { addisStartOfDay, formatBirr, formatKm, formatTime } from "@/lib/format";
import { listDriverJobs } from "@/lib/orders";

export default function RiderHome({ searchParams }: PageProps<"/rider">) {
  return (
    <Suspense fallback={<div className="space-y-4"><Skeleton className="h-20" /><Skeleton className="h-40" /></div>}>
      <Home searchParams={searchParams} />
    </Suspense>
  );
}

async function Home({ searchParams }: Pick<PageProps<"/rider">, "searchParams">) {
  await io();
  const { driver } = await requireRider();
  const sp = await searchParams;
  const active = listDriverJobs(driver.id, "active");
  const done = listDriverJobs(driver.id, "done");
  const today = addisStartOfDay();
  const doneToday = done.filter((o) => o.deliveredAt && o.deliveredAt >= today);
  const cashToday = doneToday.filter((o) => o.paymentMethod === "cash").reduce((s, o) => s + o.price, 0);
  const online = driver.status !== "offline";

  return (
    <div className="space-y-5">
      <AutoRefresh intervalMs={8000} />
      {sp.delivered && (
        <div className="flex items-center gap-2 rounded-2xl bg-brand-soft px-4 py-3 text-sm text-brand-ink">
          <CheckCircle2 className="size-5" /> Delivery completed. Nice work!
        </div>
      )}
      <OnlineToggle online={online} />
      <LocationReporter online={online} />

      <div className="grid grid-cols-2 gap-3">
        <Card className="p-4">
          <p className="text-xs text-muted">Delivered today</p>
          <p className="mt-1 text-2xl font-semibold tabular">{doneToday.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted">Cash to hand in</p>
          <p className="mt-1 text-2xl font-semibold tabular">{formatBirr(cashToday)}</p>
        </Card>
      </div>

      <section>
        <h2 className="mb-2 text-sm font-semibold">Active jobs</h2>
        {active.length === 0 ? (
          <Card>
            <EmptyState icon={<Image src="/art/rider-motorbike.webp" alt="" width={566} height={720} className="h-28 w-auto" />} title="No active jobs" body={online ? "New jobs appear here automatically." : "Go online to receive jobs."} />
          </Card>
        ) : (
          <div className="space-y-3">
            {active.map((o) => (
              <Link key={o.id} href={`/rider/jobs/${o.id}`} className="block">
                <Card className={o.status === "assigned" ? "border-info/40 ring-2 ring-info/15" : ""}>
                  <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                    <StatusBadge status={o.status} label={o.status === "assigned" ? "New job · tap to accept" : undefined} />
                    <span className="font-mono text-xs text-muted">{o.code}</span>
                  </div>
                  <div className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1 space-y-1.5 text-sm">
                      <p className="flex items-center gap-2 truncate"><span className="size-2 shrink-0 rounded-full bg-brand" />{o.pickup.label} <span className="truncate text-muted">· {o.pickup.details}</span></p>
                      <p className="flex items-center gap-2 truncate"><span className="size-2 shrink-0 rounded-sm bg-ink" />{o.dropoff.label} <span className="truncate text-muted">· {o.dropoff.details}</span></p>
                      <p className="flex flex-wrap gap-1.5 pt-1">
                        <Badge>{formatKm(o.distanceKm)}</Badge>
                        <Badge>{o.itemDescription}</Badge>
                        {o.paymentMethod === "cash" && o.paymentStatus !== "paid" && <Badge tone="sun">Collect {formatBirr(o.price)}</Badge>}
                        {o.fragile && <Badge tone="danger">Fragile</Badge>}
                      </p>
                    </div>
                    <ChevronRight className="size-5 text-muted" />
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      {done.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold">Recent deliveries</h2>
          <Card className="divide-y divide-line">
            {done.slice(0, 8).map((o) => (
              <div key={o.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate">{o.pickup.label} → {o.dropoff.label}</p>
                  <p className="text-xs text-muted">{formatTime(o.deliveredAt)} · {o.rating ? `${o.rating}★` : "not rated"}</p>
                </div>
                <span className="tabular text-ink-2">{formatBirr(o.price)}</span>
              </div>
            ))}
          </Card>
        </section>
      )}
    </div>
  );
}

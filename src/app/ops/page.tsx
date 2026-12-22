import { io } from "next/cache";
import { AlertTriangle, ArrowRight } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { Bars, Kpi, Meter, PageHeader } from "@/components/ops/kit";
import { buttonClass, Card, SectionTitle, Skeleton, VEHICLE_LABEL, VehicleIcon } from "@/components/ui";
import { overview } from "@/lib/analytics";
import { requireStaff } from "@/lib/auth";
import { formatBirr, formatMinutes, timeAgo } from "@/lib/format";
import { PAYMENT_LABELS } from "@/lib/payments";

export default function OpsOverviewPage() {
  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-96" /></div>}>
      <Overview />
    </Suspense>
  );
}

const delta = (a: number, b: number) => (b ? (a - b) / b : null);

async function Overview() {
  await io();
  await requireStaff();
  const o = overview();
  const totalClass = o.byClass.reduce((s, c) => s + c.orders, 0);
  const totalPay = o.byPayment.reduce((s, c) => s + c.orders, 0);
  const totalAreas = o.topAreas[0]?.orders ?? 1;
  const hours = Array.from({ length: 15 }, (_, i) => i + 6).map((h) => {
    const row = o.hourly.find((r) => r.hour === h);
    return { label: `${h}`, value: row?.today ?? 0, secondary: row?.avg ?? 0 };
  });
  const days = o.daily.map((d) => ({ label: new Date(d.day + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" }), value: d.orders }));

  return (
    <>
      <AutoRefresh intervalMs={15000} />
      <PageHeader
        title="Overview"
        subtitle="Today in Addis Ababa, compared with the same time yesterday"
        actions={
          <Link href="/ops/dispatch" className={buttonClass("primary")}>
            Open dispatch <ArrowRight className="size-4" />
          </Link>
        }
      />
      <div className="space-y-6 p-6">
        {o.live.waiting > 0 && o.live.oldestWaitingMin > 10 && (
          <Link href="/ops/dispatch" className="flex items-center gap-3 rounded-2xl border border-sun/50 bg-sun-soft px-4 py-3 text-sm">
            <AlertTriangle className="size-5 text-[#8a5a00]" />
            <span>
              <strong>{o.live.waiting} order{o.live.waiting > 1 ? "s" : ""}</strong> waiting for a rider. Oldest placed {timeAgo(o.live.oldestWaiting)}.
            </span>
            <ArrowRight className="ml-auto size-4" />
          </Link>
        )}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
          <Kpi label="Orders today" value={o.today.orders} delta={delta(o.today.orders, o.yesterday.orders)} hint="vs yesterday" />
          <Kpi label="Gross bookings" value={formatBirr(o.today.revenue)} delta={delta(o.today.revenue, o.yesterday.revenue)} hint="vs yesterday" />
          <Kpi label="Avg. delivery time" value={o.today.avgDeliveryMin ? formatMinutes(o.today.avgDeliveryMin) : "—"} hint="order → doorstep" />
          <Kpi label="On-time (7 days)" value={o.onTimeRate != null ? `${Math.round(o.onTimeRate * 100)}%` : "—"} hint="within quoted ETA" />
          <Kpi label="Needs rider" value={o.live.waiting} tone={o.live.waiting ? "warn" : undefined} hint={`${o.live.inProgress} in progress`} />
          <Kpi label="Riders online" value={`${o.fleet.online}/${o.fleet.total}`} hint={`${o.fleet.busy} on a job`} />
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
          <Card className="p-5">
            <SectionTitle action={<span className="text-xs text-muted">bars: today · dashed: 7-day average</span>}>Orders by hour</SectionTitle>
            <Bars data={hours} format={(n) => n.toFixed(n % 1 ? 1 : 0)} />
          </Card>
          <Card className="p-5">
            <SectionTitle>Where time goes (7 days)</SectionTitle>
            <div className="space-y-4">
              {[
                ["Waiting for dispatch", o.legs.dispatch],
                ["Rider to pickup", o.legs.to_pickup],
                ["Pickup to doorstep", o.legs.in_transit],
              ].map(([label, v]) => (
                <Meter key={label as string} label={label} value={(v as number) ?? 0} total={Math.max(o.legs.dispatch ?? 0, o.legs.to_pickup ?? 0, o.legs.in_transit ?? 0, 1)} right={v ? formatMinutes(v as number) : "—"} />
              ))}
            </div>
            <p className="mt-4 text-xs text-muted">The longest bar is where to look first when delivery times slip.</p>
          </Card>
        </div>

        <Card className="p-5">
          <SectionTitle>Orders, last 14 days</SectionTitle>
          <Bars data={days} height={120} highlightLast />
        </Card>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="p-5">
            <SectionTitle>Vehicle mix (30 days)</SectionTitle>
            <div className="space-y-3">
              {o.byClass
                .sort((a, b) => b.orders - a.orders)
                .map((c) => (
                  <Meter
                    key={c.vehicle_class}
                    label={<span className="inline-flex items-center gap-2"><VehicleIcon cls={c.vehicle_class} className="size-4" /> {VEHICLE_LABEL[c.vehicle_class]}</span>}
                    value={c.orders}
                    total={totalClass}
                    right={<>{c.orders} · <span className="text-muted">{formatBirr(c.revenue ?? 0)}</span></>}
                  />
                ))}
            </div>
          </Card>
          <Card className="p-5">
            <SectionTitle>Payment methods (30 days)</SectionTitle>
            <div className="space-y-3">
              {o.byPayment.map((p) => (
                <Meter key={p.payment_method} label={PAYMENT_LABELS[p.payment_method]} value={p.orders} total={totalPay} right={`${Math.round((p.orders / totalPay) * 100)}%`} />
              ))}
            </div>
          </Card>
          <Card className="p-5">
            <SectionTitle>Busiest pickup areas (30 days)</SectionTitle>
            <div className="space-y-3">
              {o.topAreas.map((a) => (
                <Meter key={a.area} label={a.area} value={a.orders} total={totalAreas} />
              ))}
            </div>
          </Card>
        </div>

        <Card>
          <div className="px-5 pt-5">
            <SectionTitle action={<Link href="/ops/fleet" className="text-xs text-brand hover:underline">Manage fleet</Link>}>Rider performance (7 days)</SectionTitle>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-y border-line bg-paper/60 text-left text-xs text-muted">
                <tr>
                  <th className="px-5 py-2 font-medium">Rider</th>
                  <th className="px-5 py-2 font-medium">Vehicle</th>
                  <th className="px-5 py-2 text-right font-medium">Delivered</th>
                  <th className="px-5 py-2 text-right font-medium">Avg. time</th>
                  <th className="px-5 py-2 text-right font-medium">Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {o.riders.map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-2.5 font-medium">{r.name}</td>
                    <td className="px-5 py-2.5 text-ink-2"><span className="inline-flex items-center gap-2"><VehicleIcon cls={r.vehicle_class} className="size-4" />{VEHICLE_LABEL[r.vehicle_class]}</span></td>
                    <td className="px-5 py-2.5 text-right tabular">{r.delivered}</td>
                    <td className="px-5 py-2.5 text-right tabular">{r.avg_min ? formatMinutes(r.avg_min) : "—"}</td>
                    <td className="px-5 py-2.5 text-right tabular">{r.rating ? `${r.rating.toFixed(1)} ★` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}

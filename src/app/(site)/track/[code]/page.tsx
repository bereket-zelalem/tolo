import { io } from "next/cache";
import { CheckCircle2, MessageCircle, Phone, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { retryPayment } from "@/app/actions/customer";
import { AutoRefresh } from "@/components/auto-refresh";
import { LiveMap, type MapMarker } from "@/components/map";
import { CancelOrderButton, RatingForm } from "@/components/site/track-actions";
import { Button, Card, cx, Skeleton, VehicleIcon } from "@/components/ui";
import { getDriver } from "@/lib/fleet";
import { displayPhone, formatBirr, formatDateTime, formatKm, formatMinutes, formatTime } from "@/lib/format";
import type { Dict } from "@/lib/i18n";
import { getDict } from "@/lib/lang";
import { getOrderByCode, listEvents } from "@/lib/orders";
import { PAYMENT_LABELS } from "@/lib/payments";
import { PACKAGE_SIZE_INFO } from "@/lib/pricing";
import { ACTIVE_STATUSES, type OrderStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Track delivery", robots: { index: false } };

export default function TrackPage({ params, searchParams }: PageProps<"/track/[code]">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-8"><Skeleton className="h-[480px]" /></div>}>
      <Track params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const PROGRESS: OrderStatus[] = ["placed", "assigned", "picked_up", "delivered"];
function progressIndex(s: OrderStatus) {
  if (s === "en_route_pickup") return 1;
  return Math.max(0, PROGRESS.indexOf(s));
}

async function Track({ params, searchParams }: Pick<PageProps<"/track/[code]">, "params" | "searchParams">) {
  await io();
  const { code } = await params;
  const sp = await searchParams;
  const { t } = await getDict();
  const order = getOrderByCode(code);
  if (!order) notFound();
  const driver = order.driverId ? getDriver(order.driverId) : null;
  const events = listEvents(order.id).reverse();
  const live = ACTIVE_STATUSES.includes(order.status) || order.status === "pending_payment";
  const statusLabel = t[`status_${order.status}` as keyof Dict];
  const idx = progressIndex(order.status);

  const markers: MapMarker[] = [
    { id: "pickup", kind: "pickup", lat: order.pickup.lat, lng: order.pickup.lng, label: order.pickup.label },
    { id: "dropoff", kind: "dropoff", lat: order.dropoff.lat, lng: order.dropoff.lng, label: order.dropoff.label },
  ];
  if (driver?.lat != null && driver.lng != null && ["assigned", "en_route_pickup", "picked_up"].includes(order.status)) {
    markers.push({ id: "driver", kind: "driver", lat: driver.lat, lng: driver.lng!, vehicleClass: driver.vehicleClass, driverStatus: "busy", highlight: true, label: driver.name });
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      {live && <AutoRefresh intervalMs={6000} />}
      {(sp.new || sp.paid) && order.status !== "cancelled" && (
        <div className="mb-5 flex items-center gap-3 rounded-2xl bg-brand-soft px-4 py-3 text-sm text-brand-ink">
          <CheckCircle2 className="size-5 shrink-0" />
          {sp.paid ? "Payment received. " : "Order booked. "}We sent the tracking link and delivery code by SMS.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-6">
          <Card className="relative overflow-hidden">
            <LiveMap markers={markers} routes={[{ id: "trip", from: [order.pickup.lat, order.pickup.lng], to: [order.dropoff.lat, order.dropoff.lng], dashed: true }]} className="h-[440px] w-full sm:h-[520px]" />
            {/* Status sheet over the map, like the app */}
            <div className="absolute inset-x-3 bottom-3 z-[500] rounded-3xl bg-card/95 p-5 shadow-xl backdrop-blur sm:inset-x-4 sm:bottom-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h1 className="text-3xl font-bold tracking-tight">{headline(order.status, order.etaMinutes, statusLabel)}</h1>
                  <p className="mt-1 text-sm text-muted">
                    <span className="font-mono">{order.code}</span>
                    {live && order.status !== "pending_payment" ? ` · ${statusLabel} · ${t.updated_live}` : ""}
                  </p>
                  {order.status === "cancelled" && order.cancelReason && <p className="mt-1 text-sm text-muted">{order.cancelReason}</p>}
                </div>
                <span className="grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand">
                  <VehicleIcon cls={order.vehicleClass} className="size-6" />
                </span>
              </div>
              {order.status !== "cancelled" && order.status !== "pending_payment" && (
                <div className="mt-4 grid grid-cols-4 gap-1.5">
                  {PROGRESS.map((st, i) => (
                    <div key={st}>
                      <div className={cx("h-1.5 rounded-full", i <= idx ? "bg-brand" : "bg-line")} />
                      <p className={cx("mt-1.5 hidden text-xs sm:block", i <= idx ? "font-medium text-ink" : "text-muted")}>{t[`status_${st}` as keyof Dict]}</p>
                    </div>
                  ))}
                </div>
              )}
              {order.status === "pending_payment" && (
                <form action={retryPayment.bind(null, order.code)} className="mt-4">
                  <Button size="lg" className="h-14 w-full">{t.complete_payment} · {formatBirr(order.price)}</Button>
                </form>
              )}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="mb-4 text-sm font-semibold">{t.timeline}</h2>
            <ol className="space-y-4">
              {events.map((e, i) => (
                <li key={e.id} className="flex gap-3">
                  <span className={cx("mt-1.5 size-2 shrink-0 rounded-full", i === 0 ? "bg-brand" : "bg-line-strong")} />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className={i === 0 ? "font-medium" : "text-ink-2"}>{e.message}</p>
                  </div>
                  <time className="text-xs text-muted tabular">{formatTime(e.createdAt)}</time>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-6">
          {driver && order.status !== "cancelled" && (
            <Card className="p-5">
              <p className="text-xs text-muted">{t.your_rider}</p>
              <div className="mt-3 flex items-center gap-3">
                <span className="grid size-14 place-items-center rounded-full bg-brand-soft text-lg font-bold text-brand">
                  {driver.name.split(" ").map((p) => p[0]).join("").slice(0, 2)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-bold">{driver.name}</p>
                  <p className="text-sm text-muted">{driver.vehicleModel}</p>
                </div>
                <span className="rounded-lg border-2 border-sun bg-sun-soft px-2.5 py-1 font-mono text-sm font-bold">{driver.plate}</span>
              </div>
              {order.status !== "delivered" && (
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <a href={`tel:${driver.phone}`} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand font-semibold text-white hover:bg-brand-ink">
                    <Phone className="size-4" /> {t.call}
                  </a>
                  <a href={`sms:${driver.phone}`} className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-line-strong font-semibold hover:bg-black/5">
                    <MessageCircle className="size-4" /> SMS
                  </a>
                </div>
              )}
            </Card>
          )}

          {["placed", "assigned", "en_route_pickup", "picked_up"].includes(order.status) && (
            <Card className="border-sun/40 bg-sun-soft/50 p-5">
              <div className="flex items-center gap-2 text-sm font-medium">
                <ShieldCheck className="size-4 text-[#8a5a00]" /> {t.delivery_code}
              </div>
              <p className="mt-2 font-mono text-3xl font-semibold tracking-[0.3em]">{order.deliveryOtp}</p>
              <p className="mt-1 text-xs text-ink-2">{t.delivery_code_hint}</p>
            </Card>
          )}

          {order.status === "delivered" && (
            <Card className="p-5">
              {order.rating ? (
                <p className="text-sm">{t.thanks_rating} ({order.rating}/5)</p>
              ) : (
                <RatingForm code={order.code} title={t.rate} thanks={t.thanks_rating} />
              )}
            </Card>
          )}

          <Card className="divide-y divide-line text-sm">
            <div className="p-5">
              <h2 className="mb-3 text-sm font-semibold">{t.details}</h2>
              <Detail label={t.pickup} value={order.pickup.label} sub={order.pickup.details} />
              <Detail label={t.dropoff} value={order.dropoff.label} sub={[order.dropoff.details, `${order.recipientName}, ${displayPhone(order.recipientPhone)}`].filter(Boolean).join(" · ")} />
              <Detail label={t.what_sending} value={order.itemDescription} sub={`${PACKAGE_SIZE_INFO[order.packageSize].label} · ${formatKm(order.distanceKm)}${order.fragile ? " · fragile" : ""}`} />
              {order.scheduledFor && <Detail label={t.schedule} value={formatDateTime(order.scheduledFor)} />}
            </div>
            <div className="p-5">
              <ul className="space-y-1.5">
                {order.priceBreakdown.map((l) => (
                  <li key={l.label} className="flex justify-between text-ink-2">
                    <span>{l.label}</span>
                    <span className="tabular">{formatBirr(l.amount)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex justify-between border-t border-line pt-3 font-semibold">
                <span>{t.price}</span>
                <span className="tabular">{formatBirr(order.price)}</span>
              </div>
              <p className="mt-2 text-xs text-muted">
                {PAYMENT_LABELS[order.paymentMethod]} · {order.paymentStatus}
              </p>
            </div>
            {["pending_payment", "placed", "assigned"].includes(order.status) && (
              <div className="p-5">
                <CancelOrderButton code={order.code} label={t.cancel_order} />
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function Detail({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="mb-3 last:mb-0">
      <p className="text-xs text-muted">{label}</p>
      <p className="font-medium">{value}</p>
      {sub && <p className="text-ink-2">{sub}</p>}
    </div>
  );
}

function headline(status: OrderStatus, eta: number, fallback: string) {
  if (status === "placed") return "Finding a rider";
  if (status === "assigned" || status === "en_route_pickup") return "Rider on the way";
  if (status === "picked_up") return `Arriving in ${formatMinutes(eta)}`;
  return fallback;
}

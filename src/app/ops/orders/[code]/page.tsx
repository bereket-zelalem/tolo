import { io } from "next/cache";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { LiveMap, type MapMarker } from "@/components/map";
import { PageHeader } from "@/components/ops/kit";
import { OrderControls } from "@/components/ops/order-controls";
import { Badge, Card, SectionTitle, Skeleton, StatusBadge, VEHICLE_LABEL } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { rankCandidates } from "@/lib/dispatch";
import { getDriver, listDrivers } from "@/lib/fleet";
import { displayPhone, formatBirr, formatDateTime, formatKm, formatMinutes, formatTime, minutesBetween } from "@/lib/format";
import { listMessages } from "@/lib/notify";
import { getOrderByCode, listEvents } from "@/lib/orders";
import { PAYMENT_LABELS } from "@/lib/payments";
import { PACKAGE_SIZE_INFO } from "@/lib/pricing";
import { ACTIVE_STATUSES } from "@/lib/types";

export const metadata: Metadata = { title: "Order" };

export default function OrderPage({ params }: PageProps<"/ops/orders/[code]">) {
  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-[600px]" /></div>}>
      <OrderDetail params={params} />
    </Suspense>
  );
}

async function OrderDetail({ params }: Pick<PageProps<"/ops/orders/[code]">, "params">) {
  await io();
  await requireStaff();
  const { code } = await params;
  const o = getOrderByCode(code);
  if (!o) notFound();
  const driver = o.driverId ? getDriver(o.driverId) : null;
  const events = listEvents(o.id);
  const messages = listMessages(50, o.id);
  const options = ["placed", "assigned", "en_route_pickup"].includes(o.status)
    ? rankCandidates(o, listDrivers())
        .filter((c) => c.driver.id !== o.driverId)
        .map((c) => ({ id: c.driver.id, label: `${c.driver.name} · ${formatKm(c.distanceKm)} away${c.driver.activeJobs ? ` · ${c.driver.activeJobs} job` : ""}` }))
    : [];
  const total = minutesBetween(o.createdAt, o.deliveredAt);

  const markers: MapMarker[] = [
    { id: "p", kind: "pickup", lat: o.pickup.lat, lng: o.pickup.lng, label: o.pickup.label },
    { id: "x", kind: "dropoff", lat: o.dropoff.lat, lng: o.dropoff.lng, label: o.dropoff.label },
  ];
  if (driver?.lat != null && driver.lng != null && ACTIVE_STATUSES.includes(o.status)) {
    markers.push({ id: "d", kind: "driver", lat: driver.lat, lng: driver.lng, vehicleClass: driver.vehicleClass, driverStatus: driver.status, highlight: true, label: driver.name });
  }

  return (
    <>
      {ACTIVE_STATUSES.includes(o.status) && <AutoRefresh intervalMs={8000} />}
      <PageHeader
        title={o.code}
        subtitle={
          <span className="flex items-center gap-2">
            <StatusBadge status={o.status} /> {VEHICLE_LABEL[o.vehicleClass]} · placed {formatDateTime(o.createdAt)}
          </span>
        }
        actions={
          <>
            <Link href="/ops/orders" className="inline-flex items-center gap-1 text-sm text-ink-2 hover:underline">
              <ArrowLeft className="size-4" /> Orders
            </Link>
            <Link href={`/track/${o.code}`} target="_blank" className="inline-flex items-center gap-1 text-sm text-ink-2 hover:underline">
              Customer view <ExternalLink className="size-3.5" />
            </Link>
          </>
        }
      />
      <div className="grid gap-6 p-6 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-6">
          <Card className="overflow-hidden">
            <LiveMap markers={markers} routes={[{ id: "t", from: [o.pickup.lat, o.pickup.lng], to: [o.dropoff.lat, o.dropoff.lng], dashed: true }]} className="h-80 w-full" />
            <div className="grid divide-y divide-line border-t border-line sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              <Stop label="Pickup" area={o.pickup.label} details={o.pickup.details} person={o.senderName} phone={o.senderPhone} floors={o.floorsPickup} />
              <Stop label="Drop-off" area={o.dropoff.label} details={o.dropoff.details} person={o.recipientName} phone={o.recipientPhone} floors={o.floorsDropoff} />
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <SectionTitle>Timeline</SectionTitle>
              <ol className="space-y-3">
                {events.map((e) => (
                  <li key={e.id} className="flex gap-3 text-sm">
                    <time className="w-12 shrink-0 text-xs text-muted tabular">{formatTime(e.createdAt)}</time>
                    <span className="min-w-0 flex-1">{e.message}</span>
                    <Badge>{e.actor.split(":")[0]}</Badge>
                  </li>
                ))}
              </ol>
              {total != null && <p className="mt-4 border-t border-line pt-3 text-sm text-muted">Delivered in {formatMinutes(total)} (quoted {formatMinutes(o.etaMinutes)})</p>}
            </Card>
            <Card className="p-5">
              <SectionTitle>SMS sent</SectionTitle>
              {messages.length === 0 ? (
                <p className="text-sm text-muted">No messages for this order.</p>
              ) : (
                <ul className="space-y-3">
                  {messages.map((m) => (
                    <li key={m.id} className="text-sm">
                      <p className="text-xs text-muted">
                        {displayPhone(m.toPhone)} · {formatTime(m.createdAt)} · {m.status}
                      </p>
                      <p className="text-ink-2">{m.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <SectionTitle>Actions</SectionTitle>
            <OrderControls orderId={o.id} status={o.status} options={options} />
            {!["placed", "assigned", "en_route_pickup", "pending_payment"].includes(o.status) && <p className="text-sm text-muted">No actions available for {o.status.replace(/_/g, " ")} orders.</p>}
          </Card>

          <Card className="p-5 text-sm">
            <SectionTitle>Rider</SectionTitle>
            {driver ? (
              <div>
                <p className="font-medium">{driver.name}</p>
                <p className="text-muted">{driver.vehicleModel} · <span className="font-mono">{driver.plate}</span></p>
                <a href={`tel:${driver.phone}`} className="text-brand hover:underline">{displayPhone(driver.phone)}</a>
              </div>
            ) : (
              <p className="text-muted">Not assigned</p>
            )}
          </Card>

          <Card className="p-5 text-sm">
            <SectionTitle>Item</SectionTitle>
            <p className="font-medium">{o.itemDescription}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge>{PACKAGE_SIZE_INFO[o.packageSize].label}</Badge>
              <Badge>{o.weightKg} kg</Badge>
              <Badge>{formatKm(o.distanceKm)}</Badge>
              {o.fragile && <Badge tone="danger">Fragile</Badge>}
              {o.helpers > 0 && <Badge tone="info">{o.helpers} crew</Badge>}
            </div>
            {o.scheduledFor && <p className="mt-2 text-ink-2">Scheduled for {formatDateTime(o.scheduledFor)}</p>}
            {o.notes && <p className="mt-2 rounded-lg bg-paper px-3 py-2 text-ink-2">“{o.notes}”</p>}
            <p className="mt-3 text-xs text-muted">Delivery code: <span className="font-mono">{o.deliveryOtp}</span></p>
          </Card>

          <Card className="p-5 text-sm">
            <SectionTitle>Payment</SectionTitle>
            <ul className="space-y-1.5">
              {o.priceBreakdown.map((l) => (
                <li key={l.label} className="flex justify-between text-ink-2">
                  <span>{l.label}</span>
                  <span className="tabular">{formatBirr(l.amount)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex justify-between border-t border-line pt-3 font-semibold">
              <span>Total</span>
              <span className="tabular">{formatBirr(o.price)}</span>
            </div>
            <p className="mt-2 text-xs text-muted">
              {PAYMENT_LABELS[o.paymentMethod]} · <span className={o.paymentStatus === "paid" ? "text-brand-ink" : ""}>{o.paymentStatus}</span>
              {o.paymentRef && <> · <span className="font-mono">{o.paymentRef}</span></>}
            </p>
            {o.rating && <p className="mt-2 text-xs text-muted">Customer rating: {o.rating}/5</p>}
          </Card>
        </div>
      </div>
    </>
  );
}

function Stop({ label, area, details, person, phone, floors }: { label: string; area: string; details: string; person: string; phone: string; floors: number }) {
  return (
    <div className="p-4 text-sm">
      <p className="text-xs text-muted">{label}</p>
      <p className="font-medium">{area}</p>
      <p className="text-ink-2">{details}{floors ? ` · ${floors} floor${floors > 1 ? "s" : ""}, no lift` : ""}</p>
      <p className="mt-1 text-xs">
        {person} · <a href={`tel:${phone}`} className="text-brand hover:underline">{displayPhone(phone)}</a>
      </p>
    </div>
  );
}

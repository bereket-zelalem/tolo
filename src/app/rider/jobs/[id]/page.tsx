import { io } from "next/cache";
import { ArrowLeft, Phone } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LiveMap, type MapMarker } from "@/components/map";
import { JobActions } from "@/components/rider/controls";
import { Badge, Card, Skeleton, StatusBadge } from "@/components/ui";
import { requireRider } from "@/lib/auth";
import { displayPhone, formatBirr, formatKm } from "@/lib/format";
import { getOrder } from "@/lib/orders";
import { PAYMENT_LABELS } from "@/lib/payments";
import { PACKAGE_SIZE_INFO } from "@/lib/pricing";

export default function JobPage({ params }: PageProps<"/rider/jobs/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[480px]" />}>
      <Job params={params} />
    </Suspense>
  );
}

async function Job({ params }: Pick<PageProps<"/rider/jobs/[id]">, "params">) {
  await io();
  const { driver } = await requireRider();
  const { id } = await params;
  const o = getOrder(Number(id));
  if (!o || o.driverId !== driver.id) notFound();

  const markers: MapMarker[] = [
    { id: "pickup", kind: "pickup", lat: o.pickup.lat, lng: o.pickup.lng, label: o.pickup.label },
    { id: "dropoff", kind: "dropoff", lat: o.dropoff.lat, lng: o.dropoff.lng, label: o.dropoff.label },
  ];
  if (driver.lat != null && driver.lng != null) {
    markers.push({ id: "me", kind: "driver", lat: driver.lat, lng: driver.lng, vehicleClass: driver.vehicleClass, driverStatus: "busy", label: "You" });
  }
  const cashDue = o.paymentMethod === "cash" && o.paymentStatus !== "paid" ? o.price : null;
  const heading = o.status === "picked_up" ? o.dropoff : o.pickup;

  return (
    <div className="space-y-4">
      <Link href="/rider" className="inline-flex items-center gap-1 text-sm text-ink-2">
        <ArrowLeft className="size-4" /> Jobs
      </Link>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3">
          <StatusBadge status={o.status} />
          <span className="font-mono text-xs text-muted">{o.code}</span>
        </div>
        <LiveMap markers={markers} routes={[{ id: "r", from: [o.pickup.lat, o.pickup.lng], to: [o.dropoff.lat, o.dropoff.lng], dashed: true }]} className="h-56 w-full border-y border-line" />
        <div className="divide-y divide-line">
          <Stop
            tone="pickup"
            title="Pickup"
            area={o.pickup.label}
            details={o.pickup.details}
            person={o.senderName}
            phone={o.senderPhone}
            done={o.status === "picked_up" || o.status === "delivered"}
          />
          <Stop tone="dropoff" title="Drop-off" area={o.dropoff.label} details={o.dropoff.details} person={o.recipientName} phone={o.recipientPhone} done={o.status === "delivered"} />
        </div>
      </Card>

      <Card className="p-4 text-sm">
        <p className="font-medium">{o.itemDescription}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Badge>{PACKAGE_SIZE_INFO[o.packageSize].label}</Badge>
          <Badge>{o.weightKg} kg</Badge>
          <Badge>{formatKm(o.distanceKm)}</Badge>
          {o.fragile && <Badge tone="danger">Fragile</Badge>}
          {o.helpers > 0 && <Badge tone="info">{o.helpers} crew</Badge>}
          {o.floorsPickup + o.floorsDropoff > 0 && <Badge tone="info">{o.floorsPickup}F → {o.floorsDropoff}F stairs</Badge>}
        </div>
        {o.notes && <p className="mt-3 rounded-xl bg-paper px-3 py-2 text-ink-2">“{o.notes}”</p>}
        <div className="mt-3 flex justify-between border-t border-line pt-3">
          <span className="text-muted">{PAYMENT_LABELS[o.paymentMethod]}</span>
          <span className={cashDue ? "font-semibold text-[#8a5a00]" : "text-brand-ink"}>{cashDue ? `Collect ${formatBirr(cashDue)}` : "Prepaid"}</span>
        </div>
      </Card>

      {o.status !== "delivered" && o.status !== "cancelled" && (
        <div className="sticky bottom-0 -mx-4 bg-gradient-to-t from-paper via-paper to-transparent px-4 pb-4 pt-6">
          <JobActions orderId={o.id} status={o.status} cashDue={cashDue} navigateTo={{ lat: heading.lat, lng: heading.lng }} />
        </div>
      )}
    </div>
  );
}

function Stop({ tone, title, area, details, person, phone, done }: { tone: "pickup" | "dropoff"; title: string; area: string; details: string; person: string; phone: string; done: boolean }) {
  return (
    <div className={`flex items-start gap-3 px-4 py-3 ${done ? "opacity-50" : ""}`}>
      <span className={`mt-1 grid size-6 shrink-0 place-items-center text-[11px] font-semibold text-white ${tone === "pickup" ? "rounded-full bg-brand" : "rounded-md bg-ink"}`}>
        {tone === "pickup" ? "A" : "B"}
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="text-xs text-muted">{title}</p>
        <p className="font-medium">{area}</p>
        <p className="text-ink-2">{details}</p>
        <p className="mt-1 text-xs text-muted">{person} · {displayPhone(phone)}</p>
      </div>
      <a href={`tel:${phone}`} aria-label={`Call ${person}`} className="grid size-10 shrink-0 place-items-center rounded-full border border-line-strong">
        <Phone className="size-4" />
      </a>
    </div>
  );
}

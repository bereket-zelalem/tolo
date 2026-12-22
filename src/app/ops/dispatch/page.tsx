import { io } from "next/cache";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { DispatchBoard, type BoardCandidate } from "@/components/ops/dispatch-board";
import { PageHeader } from "@/components/ops/kit";
import { Skeleton } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { getSetting } from "@/lib/db";
import { autoDispatchEnabled, rankCandidates } from "@/lib/dispatch";
import { listDrivers } from "@/lib/fleet";
import { listOrders } from "@/lib/orders";
import { nowMs } from "@/lib/format";

export const metadata: Metadata = { title: "Dispatch" };

export default function DispatchPage() {
  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-[600px]" /></div>}>
      <Dispatch />
    </Suspense>
  );
}

async function Dispatch() {
  await io();
  await requireStaff();
  const drivers = listDrivers();
  const queue = listOrders({ status: "placed", limit: 200 }).orders.reverse(); // oldest first
  const inProgress = listOrders({ status: "active", limit: 200 }).orders.filter((o) => o.status !== "placed");
  const candidates: Record<number, BoardCandidate[]> = {};
  for (const o of queue) {
    candidates[o.id] = rankCandidates(o, drivers)
      .slice(0, 4)
      .map((c) => ({
        driverId: c.driver.id,
        name: c.driver.name,
        distanceKm: c.distanceKm,
        etaToPickupMin: c.etaToPickupMin,
        status: c.driver.status,
        activeJobs: c.driver.activeJobs,
      }));
  }

  return (
    <>
      <AutoRefresh intervalMs={5000} />
      <PageHeader title="Dispatch" subtitle={`${queue.length} waiting · ${inProgress.length} on the road · ${drivers.filter((d) => d.status === "available").length} riders free`} />
      <DispatchBoard
        queue={queue}
        inProgress={inProgress}
        drivers={drivers}
        candidates={candidates}
        autoDispatch={autoDispatchEnabled()}
        radiusKm={Number(getSetting("dispatch_radius_km"))}
        now={nowMs()}
      />
    </>
  );
}

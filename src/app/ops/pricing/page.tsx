import { io } from "next/cache";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ops/kit";
import { PricingForm, RadiusForm } from "@/components/ops/forms";
import { Card, Skeleton, VehicleIcon } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { getSetting } from "@/lib/db";
import { listVehicleClasses } from "@/lib/fleet";
import { formatBirr, formatMinutes } from "@/lib/format";
import { PEAK_MULTIPLIER, quote } from "@/lib/pricing";

export const metadata: Metadata = { title: "Pricing" };

export default function PricingPage() {
  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-[600px]" /></div>}>
      <Pricing />
    </Suspense>
  );
}

const SAMPLE_KM = [3, 8, 15];

async function Pricing() {
  await io();
  const user = await requireStaff();
  const classes = listVehicleClasses();
  const isAdmin = user.role === "admin";

  return (
    <>
      <PageHeader title="Pricing & dispatch rules" subtitle={`Prices in birr. Peak hours (07–09, 17–19) add ${Math.round((PEAK_MULTIPLIER - 1) * 100)}%.${isAdmin ? "" : " Only admins can edit."}`} />
      <div className="space-y-6 p-6">
        {isAdmin && (
          <Card className="p-5">
            <RadiusForm value={Number(getSetting("dispatch_radius_km"))} />
          </Card>
        )}
        {classes.map((vc) => (
          <Card key={vc.id} className="grid gap-6 p-5 lg:grid-cols-[1fr_280px]">
            <div>
              <div className="mb-4 flex items-center gap-2">
                <VehicleIcon cls={vc.id} className="size-5 text-brand" />
                <h2 className="font-semibold">{vc.name}</h2>
              </div>
              {isAdmin ? (
                <PricingForm vc={vc} />
              ) : (
                <p className="text-sm text-ink-2">
                  {formatBirr(vc.baseFare)} base + {formatBirr(vc.perKm)}/km, minimum {formatBirr(vc.minFare)}.
                </p>
              )}
            </div>
            <div className="rounded-xl bg-paper p-4">
              <p className="mb-2 text-xs font-medium text-ink-2">Price preview (off-peak, no extras)</p>
              <table className="w-full text-sm">
                <tbody>
                  {SAMPLE_KM.filter((km) => km <= vc.maxDistanceKm).map((km) => {
                    const q = quote({ vehicle: vc, distanceKm: km, helpers: 0, floorsPickup: 0, floorsDropoff: 0, at: new Date("2026-01-01T09:00:00Z") });
                    return (
                      <tr key={km} className="border-b border-line last:border-0">
                        <td className="py-1.5 text-muted">{km} km</td>
                        <td className="py-1.5 text-right font-medium tabular">{formatBirr(q.total)}</td>
                        <td className="py-1.5 text-right text-xs text-muted tabular">~{formatMinutes(q.etaMinutes)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}

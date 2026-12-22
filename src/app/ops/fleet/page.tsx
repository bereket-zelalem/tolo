import { io } from "next/cache";
import { Plus, X } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/ops/kit";
import { DriverForm, ResetPassword } from "@/components/ops/forms";
import { Badge, buttonClass, Card, cx, DriverStatusBadge, Skeleton, VEHICLE_LABEL, VehicleIcon } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { displayPhone, timeAgo } from "@/lib/format";
import { listDrivers } from "@/lib/fleet";
import { VEHICLE_CLASSES } from "@/lib/types";

export const metadata: Metadata = { title: "Fleet" };

export default function FleetPage({ searchParams }: PageProps<"/ops/fleet">) {
  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-[600px]" /></div>}>
      <Fleet searchParams={searchParams} />
    </Suspense>
  );
}

async function Fleet({ searchParams }: Pick<PageProps<"/ops/fleet">, "searchParams">) {
  await io();
  const user = await requireStaff();
  const sp = await searchParams;
  const drivers = listDrivers({ includeInactive: true });
  const editId = typeof sp.edit === "string" ? sp.edit : null;
  const editing = editId && editId !== "new" ? drivers.find((d) => d.id === Number(editId)) : undefined;
  const isAdmin = user.role === "admin";
  const counts = VEHICLE_CLASSES.map((v) => ({
    v,
    total: drivers.filter((d) => d.active && d.vehicleClass === v).length,
    online: drivers.filter((d) => d.active && d.vehicleClass === v && d.status !== "offline").length,
  }));

  return (
    <>
      <PageHeader
        title="Fleet"
        subtitle={`${drivers.filter((d) => d.active).length} active riders and drivers`}
        actions={
          isAdmin && (
            <Link href="/ops/fleet?edit=new" className={buttonClass("primary")}>
              <Plus className="size-4" /> Add rider
            </Link>
          )
        }
      />
      <div className="grid gap-6 p-6 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {counts.map(({ v, total, online }) => (
              <Card key={v} className="flex items-center gap-3 p-4">
                <VehicleIcon cls={v} className="size-6 text-brand" strokeWidth={1.6} />
                <div>
                  <p className="text-xs text-muted">{VEHICLE_LABEL[v]}</p>
                  <p className="font-semibold tabular">{online} <span className="font-normal text-muted">/ {total} online</span></p>
                </div>
              </Card>
            ))}
          </div>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] text-sm">
                <thead className="border-b border-line bg-paper/60 text-left text-xs text-muted">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Rider</th>
                    <th className="px-4 py-2.5 font-medium">Vehicle</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 text-right font-medium">Today</th>
                    <th className="px-4 py-2.5 text-right font-medium">All time</th>
                    <th className="px-4 py-2.5 text-right font-medium">Rating</th>
                    <th className="px-4 py-2.5 font-medium">Last GPS</th>
                    <th />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {drivers.map((d) => (
                    <tr key={d.id} className={cx(!d.active && "opacity-50", editing?.id === d.id && "bg-brand-soft/40")}>
                      <td className="px-4 py-2.5">
                        <span className="block font-medium">{d.name}</span>
                        <span className="block text-xs text-muted">{displayPhone(d.phone)}</span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="flex items-center gap-2"><VehicleIcon cls={d.vehicleClass} className="size-4" /> {d.vehicleModel}</span>
                        <span className="block font-mono text-xs text-muted">{d.plate}</span>
                      </td>
                      <td className="px-4 py-2.5">{d.active ? <DriverStatusBadge status={d.status} /> : <Badge>Deactivated</Badge>}</td>
                      <td className="px-4 py-2.5 text-right tabular">{d.deliveredToday}</td>
                      <td className="px-4 py-2.5 text-right tabular">{d.deliveredTotal}</td>
                      <td className="px-4 py-2.5 text-right tabular">{d.avgRating ? `${d.avgRating} ★` : "—"}</td>
                      <td className="px-4 py-2.5 text-ink-2">{timeAgo(d.locationAt)}</td>
                      <td className="px-4 py-2.5 text-right">
                        {isAdmin && <Link href={`/ops/fleet?edit=${d.id}`} className="text-brand hover:underline">Edit</Link>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {isAdmin && editId && (editing || editId === "new") && (
          <div className="space-y-4">
            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-semibold">{editing ? `Edit ${editing.name}` : "Add a rider"}</h2>
                <Link href="/ops/fleet" aria-label="Close" className="grid size-8 place-items-center rounded-lg hover:bg-black/5">
                  <X className="size-4" />
                </Link>
              </div>
              <DriverForm key={editId} driver={editing} />
            </Card>
            {editing && (
              <Card className="p-5">
                <h2 className="mb-3 text-sm font-semibold">Reset password</h2>
                <ResetPassword driverId={editing.id} />
              </Card>
            )}
          </div>
        )}
      </div>
    </>
  );
}

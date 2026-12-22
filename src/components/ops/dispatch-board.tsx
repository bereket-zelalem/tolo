"use client";

import { Clock, MapPin, Undo2, Zap } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { assignAction, autoAssignAction, dispatchQueueAction, setAutoDispatch, unassignAction, type ActionResult } from "@/app/actions/ops";
import { LiveMap, type MapMarker, type MapRoute } from "@/components/map";
import { Badge, Button, Card, cx, DriverStatusBadge, EmptyState, StatusBadge, VehicleIcon } from "@/components/ui";
import { displayPhone, formatBirr, formatKm, timeAgo } from "@/lib/format";
import type { Driver, Order } from "@/lib/types";

export interface BoardCandidate {
  driverId: number;
  name: string;
  distanceKm: number;
  etaToPickupMin: number;
  status: Driver["status"];
  activeJobs: number;
}

export interface BoardDriver extends Driver {
  activeJobs: number;
  deliveredToday: number;
}

export function DispatchBoard({
  queue,
  inProgress,
  drivers,
  candidates,
  autoDispatch,
  radiusKm,
  now,
}: {
  queue: Order[];
  inProgress: Order[];
  drivers: BoardDriver[];
  candidates: Record<number, BoardCandidate[]>;
  autoDispatch: boolean;
  radiusKm: number;
  /** Server render time, so ages stay consistent between server and client. */
  now: number;
}) {
  const [selected, setSelected] = useState<number | null>(queue[0]?.id ?? null);
  const [tab, setTab] = useState<"queue" | "active" | "fleet">("queue");
  const [flash, setFlash] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [pending, start] = useTransition();

  const all = useMemo(() => [...queue, ...inProgress], [queue, inProgress]);
  const sel = all.find((o) => o.id === selected) ?? null;
  const driverById = useMemo(() => new Map(drivers.map((d) => [d.id, d])), [drivers]);

  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      const res = await fn();
      setFlash(res.ok ? (res.message ? { tone: "ok", text: res.message } : null) : { tone: "err", text: res.error });
    });

  const markers: MapMarker[] = drivers
    .filter((d) => d.lat != null && d.lng != null && d.status !== "offline")
    .map((d) => ({
      id: `d${d.id}`,
      kind: "driver",
      lat: d.lat!,
      lng: d.lng!,
      vehicleClass: d.vehicleClass,
      driverStatus: d.status,
      highlight: sel?.driverId === d.id,
      label: `${d.name} · ${d.status === "busy" ? `${d.activeJobs} job${d.activeJobs > 1 ? "s" : ""}` : "available"}`,
    }));
  const routes: MapRoute[] = [];
  if (sel) {
    markers.push(
      { id: `p${sel.id}`, kind: "pickup", lat: sel.pickup.lat, lng: sel.pickup.lng, label: `Pickup · ${sel.pickup.label}` },
      { id: `x${sel.id}`, kind: "dropoff", lat: sel.dropoff.lat, lng: sel.dropoff.lng, label: `Drop-off · ${sel.dropoff.label}` },
    );
    routes.push({ id: "trip", from: [sel.pickup.lat, sel.pickup.lng], to: [sel.dropoff.lat, sel.dropoff.lng], dashed: true });
    const d = sel.driverId ? driverById.get(sel.driverId) : null;
    if (d?.lat != null && d.lng != null) {
      const target = sel.status === "picked_up" ? sel.dropoff : sel.pickup;
      routes.push({ id: "drv", from: [d.lat, d.lng], to: [target.lat, target.lng], color: "#1d5fbf" });
    }
  }

  return (
    <div className="grid h-[calc(100dvh-91px)] min-h-[560px] grid-cols-1 lg:grid-cols-[420px_1fr]">
      <div className="flex min-h-0 flex-col border-r border-line bg-card">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <button
            type="button"
            role="switch"
            aria-checked={autoDispatch}
            disabled={pending}
            onClick={() => run(() => setAutoDispatch(!autoDispatch))}
            className="flex items-center gap-2 text-sm"
          >
            <span className={cx("relative h-5 w-9 rounded-full transition-colors", autoDispatch ? "bg-brand" : "bg-line-strong")}>
              <span className={cx("absolute top-0.5 size-4 rounded-full bg-white shadow transition-all", autoDispatch ? "left-[18px]" : "left-0.5")} />
            </span>
            Auto-dispatch
          </button>
          <span className="text-xs text-muted">· {radiusKm} km radius</span>
          <Button size="sm" variant="secondary" className="ml-auto" disabled={pending || !queue.length} onClick={() => run(dispatchQueueAction)}>
            <Zap className="size-3.5" /> Dispatch all
          </Button>
        </div>

        <div className="flex gap-1 border-b border-line px-3 py-2 text-sm">
          {([
            ["queue", `Queue`, queue.length],
            ["active", "In progress", inProgress.length],
            ["fleet", "Riders", drivers.filter((d) => d.status !== "offline").length],
          ] as const).map(([id, label, n]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cx("rounded-lg px-3 py-1.5", tab === id ? "bg-ink text-white" : "text-ink-2 hover:bg-black/5")}
            >
              {label} <span className="tabular opacity-70">{n}</span>
            </button>
          ))}
        </div>

        {flash && (
          <p className={cx("mx-3 mt-3 rounded-lg px-3 py-2 text-sm", flash.tone === "ok" ? "bg-brand-soft text-brand-ink" : "bg-danger-soft text-danger")}>{flash.text}</p>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {tab === "queue" &&
            (queue.length === 0 ? (
              <EmptyState icon={<Zap className="size-8" />} title="Queue is clear" body="Every paid order has a rider. New orders show up here instantly." />
            ) : (
              <div className="space-y-2">
                {queue.map((o) => {
                  const cands = candidates[o.id] ?? [];
                  const open = selected === o.id;
                  const waitMin = (now - new Date(o.createdAt).getTime()) / 60000;
                  return (
                    <Card key={o.id} className={cx("overflow-hidden transition-shadow", open && "ring-2 ring-ink/80")}>
                      <button type="button" onClick={() => setSelected(o.id)} className="block w-full px-3 py-2.5 text-left">
                        <div className="flex items-center gap-2">
                          <VehicleIcon cls={o.vehicleClass} className="size-4 text-ink-2" />
                          <span className="font-mono text-xs">{o.code}</span>
                          {o.scheduledFor ? (
                            <Badge tone="info"><Clock className="size-3" /> {new Date(o.scheduledFor).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Addis_Ababa" })}</Badge>
                          ) : (
                            <Badge tone={waitMin > 10 ? "danger" : "sun"}>{timeAgo(o.createdAt, now)}</Badge>
                          )}
                          <span className="ml-auto text-sm font-semibold tabular">{formatBirr(o.price)}</span>
                        </div>
                        <p className="mt-1.5 truncate text-sm">
                          {o.pickup.label} <span className="text-muted">→</span> {o.dropoff.label} <span className="text-muted">· {formatKm(o.distanceKm)}</span>
                        </p>
                        <p className="truncate text-xs text-muted">{o.itemDescription}</p>
                      </button>
                      {open && (
                        <div className="border-t border-line bg-paper/60 px-3 py-2.5">
                          <div className="mb-2 flex items-center justify-between text-xs text-muted">
                            <span>Nearest riders</span>
                            <button type="button" className="font-medium text-brand hover:underline" disabled={pending} onClick={() => run(() => autoAssignAction(o.id))}>
                              Auto-assign best
                            </button>
                          </div>
                          {cands.length === 0 ? (
                            <p className="text-sm text-danger">No {o.vehicleClass} riders online.</p>
                          ) : (
                            <ul className="space-y-1">
                              {cands.map((c) => (
                                <li key={c.driverId} className="flex items-center gap-2 text-sm">
                                  <span className={cx("size-1.5 rounded-full", c.status === "available" ? "bg-brand" : "bg-info")} />
                                  <span className="min-w-0 flex-1 truncate">
                                    {c.name}
                                    <span className="text-xs text-muted"> · {formatKm(c.distanceKm)} · ~{c.etaToPickupMin} min{c.activeJobs ? ` · ${c.activeJobs} job` : ""}</span>
                                  </span>
                                  <Button size="sm" variant={c.status === "available" ? "primary" : "secondary"} disabled={pending} onClick={() => run(() => assignAction(o.id, c.driverId))}>
                                    Assign
                                  </Button>
                                </li>
                              ))}
                            </ul>
                          )}
                          <Link href={`/ops/orders/${o.code}`} className="mt-2 inline-block text-xs text-ink-2 hover:underline">
                            Order details →
                          </Link>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            ))}

          {tab === "active" &&
            (inProgress.length === 0 ? (
              <EmptyState icon={<MapPin className="size-8" />} title="Nothing on the road" />
            ) : (
              <div className="space-y-2">
                {inProgress.map((o) => {
                  const d = o.driverId ? driverById.get(o.driverId) : null;
                  const late = (now - new Date(o.createdAt).getTime()) / 60000 > o.etaMinutes * 1.15;
                  return (
                    <Card key={o.id} className={cx("px-3 py-2.5", selected === o.id && "ring-2 ring-ink/80")}>
                      <button type="button" onClick={() => setSelected(o.id)} className="block w-full text-left">
                        <div className="flex items-center gap-2">
                          <StatusBadge status={o.status} />
                          {late && <Badge tone="danger">Late</Badge>}
                          <span className="font-mono text-xs text-muted">{o.code}</span>
                          <span className="ml-auto text-xs text-muted">{timeAgo(o.assignedAt, now)}</span>
                        </div>
                        <p className="mt-1.5 truncate text-sm">
                          {o.pickup.label} <span className="text-muted">→</span> {o.dropoff.label}
                        </p>
                        <p className="truncate text-xs text-muted">{d ? `${d.name} · ${displayPhone(d.phone)}` : "—"}</p>
                      </button>
                      {selected === o.id && o.status !== "picked_up" && (
                        <div className="mt-2 flex gap-2 border-t border-line pt-2">
                          <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => unassignAction(o.id))}>
                            <Undo2 className="size-3.5" /> Return to queue
                          </Button>
                          <Link href={`/ops/orders/${o.code}`} className="ml-auto self-center text-xs text-ink-2 hover:underline">
                            Details →
                          </Link>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            ))}

          {tab === "fleet" && (
            <ul className="divide-y divide-line">
              {drivers.map((d) => (
                <li key={d.id} className="flex items-center gap-3 py-2.5">
                  <span className="grid size-8 place-items-center rounded-lg bg-paper">
                    <VehicleIcon cls={d.vehicleClass} className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block truncate font-medium">{d.name}</span>
                    <span className="block text-xs text-muted">
                      {d.deliveredToday} today · GPS {timeAgo(d.locationAt, now)}
                    </span>
                  </span>
                  <DriverStatusBadge status={d.status} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="relative min-h-[360px]">
        <LiveMap markers={markers} routes={routes} className="absolute inset-0" onMarkerClick={(id) => id.startsWith("d") && setTab("fleet")} />
        <div className="pointer-events-none absolute bottom-4 left-4 z-[500] flex gap-3 rounded-xl bg-card/95 px-3 py-2 text-xs shadow">
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full border-2 border-brand" /> Available</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full border-2 border-info" /> On a job</span>
          <span className="text-muted">B bike · M moto · C car · T truck</span>
        </div>
      </div>
    </div>
  );
}

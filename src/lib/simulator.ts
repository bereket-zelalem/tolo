import "server-only";
import { autoAssign, autoDispatchEnabled } from "./dispatch";
import { listDrivers, setDriverAvailability, updateDriverLocation } from "./fleet";
import { AREAS, haversineKm } from "./geo";
import { createOrder, listDriverJobs, markOrderPaid, riderAccept, riderDelivered, riderPickedUp } from "./orders";
import type { PackageSize, PaymentMethod, VehicleClass } from "./types";

/**
 * Demo traffic generator. Each tick moves simulated riders along their jobs,
 * advances job states the way a rider would, and occasionally books a new
 * order. Riders whose position was moved by a real phone are left alone.
 */

const TIME_SCALE = 6; // simulated seconds per real second
const SPEED: Record<VehicleClass, number> = { bicycle: 13, motorbike: 24, car: 20, truck: 16 };
const ARRIVED_KM = 0.08;

const g = globalThis as unknown as { __toloSim?: { last: Map<number, [number, number]>; lastTick: number } };
const sim = (g.__toloSim ??= { last: new Map(), lastTick: Date.now() });

const pick = <T>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
const NAMES = ["Meron Tesfaye", "Abel Girma", "Liya Haile", "Kaleb Assefa", "Ruth Bekele", "Elias Kassa", "Hiwot Alemu", "Daniel Negash"];
const ITEMS: Array<[VehicleClass, PackageSize, string]> = [
  ["bicycle", "envelope", "Signed contract"],
  ["bicycle", "small", "Phone accessories"],
  ["motorbike", "small", "Cosmetics order"],
  ["motorbike", "medium", "Printer"],
  ["motorbike", "envelope", "Bank documents"],
  ["car", "large", "55\" television"],
  ["car", "medium", "Shop stock (4 boxes)"],
  ["truck", "household", "Studio apartment move"],
];

function moveToward(from: [number, number], to: [number, number], km: number): [number, number] {
  const d = haversineKm(from[0], from[1], to[0], to[1]);
  if (d <= km) return to;
  const f = km / d;
  return [from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f];
}

function spawnOrder() {
  const [vehicleClass, packageSize, item] = pick(ITEMS);
  const a = pick(AREAS);
  const near = AREAS.filter((b) => b.id !== a.id && haversineKm(a.lat, a.lng, b.lat, b.lng) < (vehicleClass === "bicycle" ? 4 : 12));
  const b = near.length ? pick(near) : pick(AREAS.filter((x) => x.id !== a.id));
  const j = () => (Math.random() - 0.5) * 0.006;
  const method: PaymentMethod = pick(["telebirr", "telebirr", "cash", "cbe_birr", "chapa"] as const);
  const order = createOrder({
    vehicleClass,
    packageSize,
    pickup: { label: a.en, details: "Near the main road, call on arrival", lat: a.lat + j(), lng: a.lng + j() },
    dropoff: { label: b.en, details: "Gate with the green sign", lat: b.lat + j(), lng: b.lng + j() },
    helpers: vehicleClass === "truck" ? 2 : 0,
    floorsPickup: vehicleClass === "truck" ? 2 : 0,
    floorsDropoff: 0,
    itemDescription: item,
    weightKg: 2,
    fragile: false,
    senderName: pick(NAMES),
    senderPhone: `+2519${Math.floor(10000000 + Math.random() * 89999999)}`,
    recipientName: pick(NAMES),
    recipientPhone: `+2519${Math.floor(10000000 + Math.random() * 89999999)}`,
    notes: "",
    paymentMethod: method,
    scheduledFor: null,
  });
  if (method !== "cash") markOrderPaid(order.id, `SIM-${order.code}`, method);
  if (autoDispatchEnabled()) autoAssign(order.id);
  return order.code;
}

export function tick(opts: { spawnChance?: number } = {}) {
  const now = Date.now();
  const dtSec = Math.min(10, (now - sim.lastTick) / 1000) * TIME_SCALE;
  sim.lastTick = now;
  const log: string[] = [];

  for (const d of listDrivers()) {
    if (d.lat == null || d.lng == null) continue;
    const last = sim.last.get(d.id);
    // A real device moved this rider since our last tick: hands off.
    if (last && (Math.abs(last[0] - d.lat) > 1e-7 || Math.abs(last[1] - d.lng) > 1e-7)) continue;

    let pos: [number, number] = [d.lat, d.lng];
    const job = d.status === "offline" ? undefined : listDriverJobs(d.id, "active")[0];
    const stepKm = (SPEED[d.vehicleClass] * dtSec) / 3600;

    try {
      if (job?.status === "assigned") {
        if (job.assignedAt && now - new Date(job.assignedAt).getTime() > 8000) {
          riderAccept(job.id, d.id);
          log.push(`${d.name} accepted ${job.code}`);
        }
      } else if (job?.status === "en_route_pickup") {
        pos = moveToward(pos, [job.pickup.lat, job.pickup.lng], stepKm);
        if (haversineKm(pos[0], pos[1], job.pickup.lat, job.pickup.lng) < ARRIVED_KM) {
          riderPickedUp(job.id, d.id);
          log.push(`${d.name} picked up ${job.code}`);
        }
      } else if (job?.status === "picked_up") {
        pos = moveToward(pos, [job.dropoff.lat, job.dropoff.lng], stepKm);
        if (haversineKm(pos[0], pos[1], job.dropoff.lat, job.dropoff.lng) < ARRIVED_KM) {
          riderDelivered(job.id, d.id, job.deliveryOtp, true);
          log.push(`${d.name} delivered ${job.code}`);
        }
      } else if (d.status === "available") {
        pos = [pos[0] + (Math.random() - 0.5) * 0.0008, pos[1] + (Math.random() - 0.5) * 0.0008];
      } else if (d.status === "offline" && Math.random() < 0.01) {
        setDriverAvailability(d.id, true);
        log.push(`${d.name} came online`);
      }
    } catch (err) {
      log.push(`${d.name}: ${(err as Error).message}`);
    }

    updateDriverLocation(d.id, pos[0], pos[1]);
    sim.last.set(d.id, pos);
  }

  if (Math.random() < (opts.spawnChance ?? 0.08)) log.push(`new order ${spawnOrder()}`);
  return log;
}

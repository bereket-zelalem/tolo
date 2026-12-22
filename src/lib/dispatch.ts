import "server-only";
import { db, getSetting } from "./db";
import { listDrivers, type DriverWithStats } from "./fleet";
import { roadDistanceKm } from "./geo";
import { assignOrder, declinedBy, getOrder } from "./orders";
import type { Order } from "./types";

export interface Candidate {
  driver: DriverWithStats;
  distanceKm: number;
  etaToPickupMin: number;
  score: number;
}

const SPEED_TO_PICKUP: Record<string, number> = { bicycle: 13, motorbike: 24, car: 20, truck: 16 };
/** Location pings older than this are treated as unreliable. */
const STALE_LOCATION_MIN = 15;

/**
 * Ranks riders who can take an order. Only riders on the right vehicle class
 * and online are considered. Score is the estimated minutes to reach pickup,
 * with penalties for riders already carrying work or with stale GPS.
 */
export function rankCandidates(order: Order, drivers = listDrivers()): Candidate[] {
  const now = Date.now();
  return drivers
    .filter((d) => d.active && d.vehicleClass === order.vehicleClass && d.status !== "offline" && d.lat != null && d.lng != null)
    .map((driver) => {
      const distanceKm = roadDistanceKm(driver.lat!, driver.lng!, order.pickup.lat, order.pickup.lng);
      const etaToPickupMin = Math.round((distanceKm / SPEED_TO_PICKUP[driver.vehicleClass]) * 60) + 3;
      const staleMin = driver.locationAt ? (now - new Date(driver.locationAt).getTime()) / 60000 : Infinity;
      const score = etaToPickupMin + driver.activeJobs * 25 + (staleMin > STALE_LOCATION_MIN ? 10 : 0);
      return { driver, distanceKm, etaToPickupMin, score };
    })
    .sort((a, b) => a.score - b.score);
}

/** Assigns the best idle rider within the dispatch radius. Returns the rider or null. */
export function autoAssign(orderId: number) {
  const order = getOrder(orderId);
  if (!order || order.status !== "placed") return null;
  if (order.scheduledFor && new Date(order.scheduledFor).getTime() - Date.now() > 60 * 60_000) return null;
  const radius = Number(getSetting("dispatch_radius_km")) || 10;
  const declined = declinedBy(order.id);
  const best = rankCandidates(order).find((c) => c.driver.status === "available" && c.distanceKm <= radius && !declined.has(c.driver.id));
  if (!best) return null;
  assignOrder(order.id, best.driver.id, "auto-dispatch");
  return best.driver;
}

/** Runs auto-dispatch over the whole queue, oldest first. */
export function dispatchQueue() {
  const ids = db()
    .prepare("SELECT id FROM orders WHERE status = 'placed' ORDER BY created_at")
    .all() as { id: number }[];
  let assigned = 0;
  for (const { id } of ids) if (autoAssign(id)) assigned++;
  return { assigned, waiting: ids.length - assigned };
}

export function autoDispatchEnabled() {
  return getSetting("auto_dispatch") === "1";
}

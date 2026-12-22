import "server-only";
import { db } from "./db";
import { addisStartOfDay } from "./format";
import type { PaymentMethod, VehicleClass } from "./types";

const DAY = 24 * 3600_000;

function one<T>(sql: string, ...params: (string | number)[]) {
  return db().prepare(sql).get(...params) as T;
}
function many<T>(sql: string, ...params: (string | number)[]) {
  return db().prepare(sql).all(...params) as T[];
}

/** julianday difference in minutes, for SQL averages. */
const MIN = (a: string, b: string) => `(julianday(${b}) - julianday(${a})) * 1440`;

export function overview() {
  const now = new Date();
  const today = addisStartOfDay(now);
  const yesterday = new Date(new Date(today).getTime() - DAY).toISOString();
  const sameTimeYesterday = new Date(now.getTime() - DAY).toISOString();
  const week = new Date(now.getTime() - 7 * DAY).toISOString();
  const month = new Date(now.getTime() - 30 * DAY).toISOString();

  const kpi = (from: string, to: string) =>
    one<{ orders: number; delivered: number; cancelled: number; revenue: number | null; avg_min: number | null }>(
      `SELECT COUNT(*) AS orders,
        SUM(status='delivered') AS delivered,
        SUM(status='cancelled') AS cancelled,
        SUM(CASE WHEN status NOT IN ('cancelled','pending_payment') THEN price END) AS revenue,
        AVG(CASE WHEN status='delivered' THEN ${MIN("created_at", "delivered_at")} END) AS avg_min
       FROM orders WHERE created_at >= ? AND created_at < ?`,
      from,
      to,
    );
  const t = kpi(today, now.toISOString());
  const y = kpi(yesterday, sameTimeYesterday);

  const live = one<{ waiting: number; in_progress: number; oldest_waiting: string | null }>(
    `SELECT SUM(status='placed') AS waiting,
      SUM(status IN ('assigned','en_route_pickup','picked_up')) AS in_progress,
      MIN(CASE WHEN status='placed' THEN created_at END) AS oldest_waiting
     FROM orders`,
  );
  const fleet = one<{ online: number; busy: number; total: number }>(
    `SELECT SUM(status != 'offline') AS online, SUM(status='busy') AS busy, COUNT(*) AS total FROM drivers WHERE active = 1`,
  );

  const onTime = one<{ on_time: number | null; total: number }>(
    `SELECT SUM(${MIN("created_at", "delivered_at")} <= eta_minutes * 1.15) AS on_time, COUNT(*) AS total
     FROM orders WHERE status='delivered' AND created_at >= ?`,
    week,
  );
  const legs = one<{ dispatch: number | null; to_pickup: number | null; in_transit: number | null }>(
    `SELECT AVG(${MIN("created_at", "assigned_at")}) AS dispatch,
      AVG(${MIN("assigned_at", "picked_up_at")}) AS to_pickup,
      AVG(${MIN("picked_up_at", "delivered_at")}) AS in_transit
     FROM orders WHERE status='delivered' AND created_at >= ?`,
    week,
  );

  // daily series for the last 14 days, bucketed by Addis calendar day
  const daily = many<{ day: string; orders: number; revenue: number | null }>(
    `SELECT date(created_at, '+3 hours') AS day, COUNT(*) AS orders,
      SUM(CASE WHEN status NOT IN ('cancelled','pending_payment') THEN price END) AS revenue
     FROM orders WHERE created_at >= ? GROUP BY day ORDER BY day`,
    new Date(new Date(today).getTime() - 13 * DAY).toISOString(),
  );

  const hourly = many<{ hour: number; today: number; avg: number }>(
    `SELECT CAST(strftime('%H', created_at, '+3 hours') AS INTEGER) AS hour,
      SUM(created_at >= ?) AS today,
      SUM(created_at < ? AND created_at >= ?) / 7.0 AS avg
     FROM orders WHERE created_at >= ? GROUP BY hour ORDER BY hour`,
    today,
    today,
    new Date(new Date(today).getTime() - 7 * DAY).toISOString(),
    new Date(new Date(today).getTime() - 7 * DAY).toISOString(),
  );

  const byClass = many<{ vehicle_class: VehicleClass; orders: number; revenue: number | null; avg_km: number }>(
    `SELECT vehicle_class, COUNT(*) AS orders,
      SUM(CASE WHEN status NOT IN ('cancelled','pending_payment') THEN price END) AS revenue, AVG(distance_km) AS avg_km
     FROM orders WHERE created_at >= ? GROUP BY vehicle_class`,
    month,
  );

  const byPayment = many<{ payment_method: PaymentMethod; orders: number }>(
    `SELECT payment_method, COUNT(*) AS orders FROM orders WHERE created_at >= ? AND status != 'cancelled' GROUP BY payment_method ORDER BY orders DESC`,
    month,
  );

  const topAreas = many<{ area: string; orders: number }>(
    `SELECT pickup_label AS area, COUNT(*) AS orders FROM orders WHERE created_at >= ? GROUP BY pickup_label ORDER BY orders DESC LIMIT 6`,
    month,
  );

  const riders = many<{ id: number; name: string; vehicle_class: VehicleClass; delivered: number; rating: number | null; avg_min: number | null }>(
    `SELECT d.id, d.name, d.vehicle_class, COUNT(o.id) AS delivered, AVG(o.rating) AS rating,
      AVG(${MIN("o.created_at", "o.delivered_at")}) AS avg_min
     FROM drivers d JOIN orders o ON o.driver_id = d.id AND o.status = 'delivered' AND o.created_at >= ?
     GROUP BY d.id ORDER BY delivered DESC LIMIT 8`,
    week,
  );

  return {
    today: {
      orders: t.orders,
      delivered: t.delivered ?? 0,
      cancelled: t.cancelled ?? 0,
      revenue: t.revenue ?? 0,
      avgDeliveryMin: t.avg_min,
    },
    yesterday: { orders: y.orders, revenue: y.revenue ?? 0, avgDeliveryMin: y.avg_min },
    live: {
      waiting: live.waiting ?? 0,
      inProgress: live.in_progress ?? 0,
      oldestWaiting: live.oldest_waiting,
      oldestWaitingMin: live.oldest_waiting ? (now.getTime() - new Date(live.oldest_waiting).getTime()) / 60000 : 0,
    },
    fleet: { online: fleet.online ?? 0, busy: fleet.busy ?? 0, total: fleet.total },
    onTimeRate: onTime.total ? (onTime.on_time ?? 0) / onTime.total : null,
    legs,
    daily,
    hourly,
    byClass,
    byPayment,
    topAreas,
    riders,
  };
}

export type Overview = ReturnType<typeof overview>;

/** Numbers for the public home page. */
export function publicStats() {
  const d = db();
  const delivered = (d.prepare("SELECT COUNT(*) AS n FROM orders WHERE status = 'delivered'").get() as { n: number }).n;
  const online = (d.prepare("SELECT COUNT(*) AS n FROM drivers WHERE active = 1 AND status != 'offline'").get() as { n: number }).n;
  const times = (
    d
      .prepare(
        `SELECT (julianday(delivered_at) - julianday(COALESCE(scheduled_for, created_at))) * 1440 AS m FROM orders
         WHERE status = 'delivered' AND delivered_at > ? AND vehicle_class != 'truck' ORDER BY m`,
      )
      .all(new Date(Date.now() - 14 * 86400_000).toISOString()) as { m: number }[]
  ).map((r) => r.m);
  const median = times.length ? Math.round(times[Math.floor(times.length / 2)]) : null;
  return { delivered, online, medianMinutes: median };
}

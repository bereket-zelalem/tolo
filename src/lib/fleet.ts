import "server-only";
import { db, nowIso, tx } from "./db";
import { hashPassword } from "./passwords";
import type { Driver, DriverStatus, VehicleClass, VehicleClassConfig } from "./types";

type Row = Record<string, unknown>;

function toVehicleClass(r: Row): VehicleClassConfig {
  return {
    id: r.id as VehicleClass,
    name: r.name as string,
    description: r.description as string,
    maxWeightKg: r.max_weight_kg as number,
    maxDistanceKm: r.max_distance_km as number,
    baseFare: r.base_fare as number,
    perKm: r.per_km as number,
    minFare: r.min_fare as number,
    helperFee: r.helper_fee as number,
    perFloorFee: r.per_floor_fee as number,
    speedKmh: r.speed_kmh as number,
    active: !!r.active,
  };
}

export function listVehicleClasses(opts: { activeOnly?: boolean } = {}): VehicleClassConfig[] {
  const rows = db()
    .prepare(`SELECT * FROM vehicle_classes ${opts.activeOnly ? "WHERE active = 1" : ""} ORDER BY sort`)
    .all() as Row[];
  return rows.map(toVehicleClass);
}

export function getVehicleClass(id: string): VehicleClassConfig | null {
  const r = db().prepare("SELECT * FROM vehicle_classes WHERE id = ?").get(id) as Row | undefined;
  return r ? toVehicleClass(r) : null;
}

export function updateVehicleClass(id: VehicleClass, v: Omit<VehicleClassConfig, "id">) {
  db()
    .prepare(
      `UPDATE vehicle_classes SET name=?, description=?, max_weight_kg=?, max_distance_km=?, base_fare=?, per_km=?, min_fare=?,
       helper_fee=?, per_floor_fee=?, speed_kmh=?, active=? WHERE id=?`,
    )
    .run(v.name, v.description, v.maxWeightKg, v.maxDistanceKm, v.baseFare, v.perKm, v.minFare, v.helperFee, v.perFloorFee, v.speedKmh, v.active ? 1 : 0, id);
}

function toDriver(r: Row): Driver {
  return {
    id: r.id as number,
    userId: (r.user_id as number | null) ?? null,
    name: r.name as string,
    phone: r.phone as string,
    vehicleClass: r.vehicle_class as VehicleClass,
    plate: r.plate as string,
    vehicleModel: r.vehicle_model as string,
    status: r.status as DriverStatus,
    lat: (r.lat as number | null) ?? null,
    lng: (r.lng as number | null) ?? null,
    locationAt: (r.location_at as string | null) ?? null,
    active: !!r.active,
    createdAt: r.created_at as string,
  };
}

export interface DriverWithStats extends Driver {
  activeJobs: number;
  deliveredToday: number;
  deliveredTotal: number;
  avgRating: number | null;
}

export function listDrivers(opts: { includeInactive?: boolean } = {}): DriverWithStats[] {
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const rows = db()
    .prepare(
      `SELECT d.*,
        (SELECT COUNT(*) FROM orders o WHERE o.driver_id = d.id AND o.status IN ('assigned','en_route_pickup','picked_up')) AS active_jobs,
        (SELECT COUNT(*) FROM orders o WHERE o.driver_id = d.id AND o.status = 'delivered' AND o.delivered_at >= ?) AS delivered_today,
        (SELECT COUNT(*) FROM orders o WHERE o.driver_id = d.id AND o.status = 'delivered') AS delivered_total,
        (SELECT AVG(rating) FROM orders o WHERE o.driver_id = d.id AND o.rating IS NOT NULL) AS avg_rating
       FROM drivers d ${opts.includeInactive ? "" : "WHERE d.active = 1"}
       ORDER BY d.active DESC, CASE d.status WHEN 'busy' THEN 0 WHEN 'available' THEN 1 ELSE 2 END, d.name`,
    )
    .all(since) as Row[];
  return rows.map((r) => ({
    ...toDriver(r),
    activeJobs: r.active_jobs as number,
    deliveredToday: r.delivered_today as number,
    deliveredTotal: r.delivered_total as number,
    avgRating: r.avg_rating == null ? null : Math.round((r.avg_rating as number) * 10) / 10,
  }));
}

export function getDriver(id: number): Driver | null {
  const r = db().prepare("SELECT * FROM drivers WHERE id = ?").get(id) as Row | undefined;
  return r ? toDriver(r) : null;
}

export function getDriverByUser(userId: number): Driver | null {
  const r = db().prepare("SELECT * FROM drivers WHERE user_id = ?").get(userId) as Row | undefined;
  return r ? toDriver(r) : null;
}

export interface DriverInput {
  name: string;
  phone: string;
  vehicleClass: VehicleClass;
  plate: string;
  vehicleModel: string;
}

/** Creates a rider and their login. Riders sign in with their phone number. */
export function createDriver(input: DriverInput, password: string) {
  return tx(() => {
    const existing = db().prepare("SELECT id FROM drivers WHERE phone = ?").get(input.phone);
    if (existing) throw new Error("A rider with this phone number already exists.");
    const login = "0" + input.phone.slice(4);
    const user = db()
      .prepare("INSERT INTO users (name, login, password_hash, role, created_at) VALUES (?, ?, ?, 'rider', ?)")
      .run(input.name, login, hashPassword(password), nowIso());
    const res = db()
      .prepare(
        `INSERT INTO drivers (user_id, name, phone, vehicle_class, plate, vehicle_model, status, active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'offline', 1, ?)`,
      )
      .run(user.lastInsertRowid, input.name, input.phone, input.vehicleClass, input.plate, input.vehicleModel, nowIso());
    return Number(res.lastInsertRowid);
  });
}

export function updateDriver(id: number, input: DriverInput & { active: boolean }) {
  tx(() => {
    const d = getDriver(id);
    if (!d) throw new Error("Rider not found.");
    const clash = db().prepare("SELECT id FROM drivers WHERE phone = ? AND id != ?").get(input.phone, id);
    if (clash) throw new Error("Another rider already uses this phone number.");
    if (!input.active) {
      const busy = db()
        .prepare("SELECT COUNT(*) AS n FROM orders WHERE driver_id = ? AND status IN ('assigned','en_route_pickup','picked_up')")
        .get(id) as { n: number };
      if (busy.n > 0) throw new Error("Reassign this rider's active jobs before deactivating them.");
    }
    db()
      .prepare(
        `UPDATE drivers SET name=?, phone=?, vehicle_class=?, plate=?, vehicle_model=?, active=?,
         status = CASE WHEN ? = 0 THEN 'offline' ELSE status END WHERE id=?`,
      )
      .run(input.name, input.phone, input.vehicleClass, input.plate, input.vehicleModel, input.active ? 1 : 0, input.active ? 1 : 0, id);
    if (d.userId) {
      db().prepare("UPDATE users SET name=?, login=? WHERE id=?").run(input.name, "0" + input.phone.slice(4), d.userId);
    }
  });
}

export function resetDriverPassword(id: number, password: string) {
  const d = getDriver(id);
  if (!d?.userId) throw new Error("Rider has no login.");
  db().prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hashPassword(password), d.userId);
  db().prepare("DELETE FROM sessions WHERE user_id = ?").run(d.userId);
}

export function setDriverAvailability(id: number, online: boolean) {
  const busy = db()
    .prepare("SELECT COUNT(*) AS n FROM orders WHERE driver_id = ? AND status IN ('assigned','en_route_pickup','picked_up')")
    .get(id) as { n: number };
  const status: DriverStatus = !online ? "offline" : busy.n > 0 ? "busy" : "available";
  if (!online && busy.n > 0) throw new Error("Finish or hand back your active jobs before going offline.");
  db().prepare("UPDATE drivers SET status = ? WHERE id = ?").run(status, id);
}

/** Recomputes busy/available after a job changes. Offline riders stay offline. */
export function refreshDriverStatus(id: number) {
  db()
    .prepare(
      `UPDATE drivers SET status = CASE
         WHEN status = 'offline' THEN 'offline'
         WHEN EXISTS (SELECT 1 FROM orders WHERE driver_id = drivers.id AND status IN ('assigned','en_route_pickup','picked_up')) THEN 'busy'
         ELSE 'available' END
       WHERE id = ?`,
    )
    .run(id);
}

export function updateDriverLocation(id: number, lat: number, lng: number) {
  db().prepare("UPDATE drivers SET lat = ?, lng = ?, location_at = ? WHERE id = ?").run(lat, lng, nowIso(), id);
}

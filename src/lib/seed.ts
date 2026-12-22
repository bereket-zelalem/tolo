import type { DatabaseSync } from "node:sqlite";
import { AREAS, roadDistanceKm, type Area } from "./geo";
import { hashPassword } from "./passwords";
import { DEFAULT_VEHICLE_CLASSES, quote } from "./pricing";
import type { OrderStatus, PackageSize, PaymentMethod, VehicleClass } from "./types";

/**
 * Seeds a fresh database with pricing, staff accounts, a rider fleet and ~30
 * days of realistic order history so the ops console has something to show on
 * first run. Deterministic: the same seed always produces the same data.
 */

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEMO_ACCOUNTS = [
  { name: "Hanna Bekele", login: "admin@tolo.et", password: "tolo-admin", role: "admin" },
  { name: "Mesfin Alemayehu", login: "dispatch@tolo.et", password: "tolo-dispatch", role: "dispatcher" },
] as const;
export const DEMO_RIDER_PASSWORD = "rider123";

const FLEET: Array<[string, string, VehicleClass, string]> = [
  ["Abebe Kebede", "0911000101", "motorbike", "Bajaj Boxer 150"],
  ["Dawit Haile", "0911000102", "motorbike", "TVS HLX 125"],
  ["Yonas Tesfaye", "0911000103", "motorbike", "Bajaj Boxer 150"],
  ["Samuel Girma", "0911000104", "motorbike", "Honda CG125"],
  ["Henok Alemu", "0911000105", "motorbike", "TVS HLX 125"],
  ["Biruk Tadesse", "0911000106", "motorbike", "Bajaj Boxer 150"],
  ["Natnael Mekonnen", "0711000107", "motorbike", "Honda CG125"],
  ["Kalkidan Bekele", "0911000108", "bicycle", "Cargo bike"],
  ["Mikias Assefa", "0911000109", "bicycle", "Cargo bike"],
  ["Robel Desta", "0911000110", "bicycle", "City bike"],
  ["Selam Getachew", "0711000111", "bicycle", "Cargo bike"],
  ["Eyob Wolde", "0911000112", "car", "Toyota Corolla"],
  ["Tewodros Lemma", "0911000113", "car", "Suzuki Dzire"],
  ["Fitsum Abera", "0911000114", "car", "Toyota HiAce van"],
  ["Nahom Tilahun", "0911000115", "car", "Toyota Probox"],
  ["Yared Mulugeta", "0911000116", "truck", "Isuzu NPR (3.5 t)"],
  ["Kidus Shiferaw", "0911000117", "truck", "Isuzu FSR (7 t)"],
  ["Amanuel Worku", "0711000118", "motorbike", "Bajaj Boxer 150"],
];

const CUSTOMER_FIRST = ["Meron", "Saron", "Bethlehem", "Liya", "Hiwot", "Tigist", "Mahlet", "Rahel", "Feven", "Ruth", "Abel", "Kaleb", "Elias", "Mulugeta", "Getnet", "Solomon", "Bereket", "Daniel", "Hailu", "Tsion"];
const CUSTOMER_LAST = ["Tesfaye", "Bekele", "Girma", "Assefa", "Haile", "Alemu", "Mengistu", "Wondimu", "Kassa", "Negash", "Demissie", "Gebre", "Ayele", "Teshome"];

const ITEMS: Record<PackageSize, string[]> = {
  envelope: ["Signed contract", "Bank documents", "Tender documents", "Passport and visa papers", "House keys", "Invitation cards"],
  small: ["Phone accessories", "Cosmetics order", "Books", "Spare parts", "Clothing order", "Coffee beans (2 kg)", "Medicine"],
  medium: ["Shoe boxes (3)", "Printer", "Injera mitad", "Baby stroller", "Office supplies", "Laptop and monitor"],
  large: ["55\" television", "Mattress", "Washing machine", "Shop stock (10 boxes)", "Office chairs (4)", "Refrigerator"],
  household: ["2-bedroom apartment move", "Studio apartment move", "Office relocation (8 desks)", "3-bedroom house move"],
};

const LANDMARKS = ["next to Dashen Bank", "behind the Total station", "opposite the Orthodox church", "near the condominium gate", "2nd floor, above the pharmacy", "beside the café", "near the roundabout", "next to Abyssinia Bank", "in the blue building", "across from the school"];

const CANCEL_REASONS = ["Customer cancelled", "Recipient unreachable", "Item not ready at pickup", "Duplicate order"];

export function seed(db: DatabaseSync) {
  const rand = mulberry32(2026);
  const pick = <T>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];
  const between = (a: number, b: number) => a + rand() * (b - a);
  const weighted = <T>(entries: Array<[T, number]>) => {
    const total = entries.reduce((s, [, w]) => s + w, 0);
    let r = rand() * total;
    for (const [v, w] of entries) if ((r -= w) <= 0) return v;
    return entries[0][0];
  };
  const jitter = (a: Area) => ({ lat: a.lat + between(-0.004, 0.004), lng: a.lng + between(-0.004, 0.004) });
  const toE164 = (p: string) => `+251${p.slice(1)}`;

  const now = new Date();
  const iso = (d: Date) => d.toISOString();
  const created = iso(new Date(now.getTime() - 60 * 24 * 3600_000));

  db.exec("BEGIN");
  try {
    // --- pricing -----------------------------------------------------------
    const insClass = db.prepare(
      `INSERT INTO vehicle_classes (id,name,description,max_weight_kg,max_distance_km,base_fare,per_km,min_fare,helper_fee,per_floor_fee,speed_kmh,active,sort)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    );
    DEFAULT_VEHICLE_CLASSES.forEach((c, i) =>
      insClass.run(c.id, c.name, c.description, c.maxWeightKg, c.maxDistanceKm, c.baseFare, c.perKm, c.minFare, c.helperFee, c.perFloorFee, c.speedKmh, 1, i),
    );

    // --- staff & riders ----------------------------------------------------
    const insUser = db.prepare("INSERT INTO users (name,login,password_hash,role,created_at) VALUES (?,?,?,?,?)");
    for (const a of DEMO_ACCOUNTS) insUser.run(a.name, a.login, hashPassword(a.password), a.role, created);

    const riderHash = hashPassword(DEMO_RIDER_PASSWORD);
    const insDriver = db.prepare(
      `INSERT INTO drivers (user_id,name,phone,vehicle_class,plate,vehicle_model,status,lat,lng,location_at,active,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,1,?)`,
    );
    const drivers: Array<{ id: number; cls: VehicleClass }> = [];
    FLEET.forEach(([name, phone, cls, model], i) => {
      const user = insUser.run(name, phone, riderHash, "rider", created);
      const plate = cls === "bicycle" ? `TL-B${String(i + 1).padStart(3, "0")}` : `AA 3-${pick(["A", "B", "C"])}${Math.floor(between(10000, 99999))}`;
      const spot = jitter(pick(AREAS));
      const status = i % 6 === 5 ? "offline" : "available";
      const res = insDriver.run(user.lastInsertRowid, name, toE164(phone), cls, plate, model, status, spot.lat, spot.lng, iso(now), created);
      drivers.push({ id: Number(res.lastInsertRowid), cls });
    });

    // --- order history ----------------------------------------------------
    const customers = Array.from({ length: 70 }, (_, i) => ({
      name: `${pick(CUSTOMER_FIRST)} ${pick(CUSTOMER_LAST)}`,
      phone: `+2519${String(12000000 + i * 131071).slice(0, 8)}`,
    }));

    const insOrder = db.prepare(
      `INSERT INTO orders (code,status,vehicle_class,package_size,item_description,weight_kg,fragile,helpers,floors_pickup,floors_dropoff,
        pickup_label,pickup_details,pickup_lat,pickup_lng,dropoff_label,dropoff_details,dropoff_lat,dropoff_lng,
        sender_name,sender_phone,recipient_name,recipient_phone,notes,distance_km,eta_minutes,price,price_breakdown,
        payment_method,payment_status,payment_ref,delivery_otp,scheduled_for,driver_id,created_at,assigned_at,picked_up_at,delivered_at,cancelled_at,cancel_reason,rating)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    );
    const insEvent = db.prepare("INSERT INTO order_events (order_id,type,message,actor,created_at) VALUES (?,?,?,?,?)");
    const insPayment = db.prepare(
      "INSERT INTO payments (order_id,provider,ref,amount,status,created_at,paid_at) VALUES (?,?,?,?,?,?,?)",
    );
    const classes = Object.fromEntries(DEFAULT_VEHICLE_CLASSES.map((c) => [c.id, c]));
    const usedCodes = new Set<string>();
    const code = () => {
      const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
      let c: string;
      do c = "TL-" + Array.from({ length: 6 }, () => alphabet[Math.floor(rand() * alphabet.length)]).join("");
      while (usedCodes.has(c));
      usedCodes.add(c);
      return c;
    };
    const driverBusy = new Map<number, { lat: number; lng: number }>();

    const makeOrder = (createdAt: Date, forcedStatus?: OrderStatus) => {
      const cls = weighted<VehicleClass>([["motorbike", 55], ["bicycle", 15], ["car", 22], ["truck", 8]]);
      const vc = classes[cls];
      const size: PackageSize =
        cls === "bicycle" ? pick(["envelope", "small"] as const)
        : cls === "motorbike" ? weighted<PackageSize>([["envelope", 3], ["small", 5], ["medium", 2]])
        : cls === "car" ? weighted<PackageSize>([["medium", 3], ["large", 5]])
        : weighted<PackageSize>([["household", 6], ["large", 2]]);

      const fromArea = pick(AREAS);
      const reachable = AREAS.filter((a) => a.id !== fromArea.id && roadDistanceKm(fromArea.lat, fromArea.lng, a.lat, a.lng) <= vc.maxDistanceKm);
      const toArea = reachable.length ? pick(reachable) : fromArea;
      const from = jitter(fromArea);
      const to = jitter(toArea);
      const distanceKm = Math.max(0.8, roadDistanceKm(from.lat, from.lng, to.lat, to.lng));
      const helpers = cls === "truck" ? Math.floor(between(2, 5)) : cls === "car" && size === "large" && rand() < 0.4 ? 1 : 0;
      const floorsPickup = cls === "truck" ? Math.floor(between(0, 5)) : 0;
      const floorsDropoff = cls === "truck" ? Math.floor(between(0, 4)) : 0;
      const q = quote({ vehicle: vc, distanceKm, helpers, floorsPickup, floorsDropoff, at: createdAt });
      const sender = pick(customers);
      const recipient = pick(customers);
      const method = weighted<PaymentMethod>([["telebirr", 45], ["cash", 25], ["cbe_birr", 18], ["chapa", 12]]);

      let status: OrderStatus = forcedStatus ?? (rand() < 0.05 ? "cancelled" : "delivered");
      const candidates = drivers.filter((d) => d.cls === cls && !driverBusy.has(d.id));
      const driver = status === "placed" || status === "pending_payment" ? null : (forcedStatus ? candidates[0] : pick(drivers.filter((d) => d.cls === cls))) ?? null;
      if (forcedStatus && forcedStatus !== "placed" && !driver) status = "placed";
      const t = (min: number) => new Date(createdAt.getTime() + min * 60_000);
      const assignedAt = driver ? t(between(1, 6)) : null;
      const pickupLeg = between(4, 14);
      const reachedStatus = (s: OrderStatus) => ["assigned", "en_route_pickup", "picked_up", "delivered"].indexOf(status) >= ["assigned", "en_route_pickup", "picked_up", "delivered"].indexOf(s);
      const cancelled = status === "cancelled";
      const pickedUpAt = !cancelled && assignedAt && reachedStatus("picked_up") ? new Date(assignedAt.getTime() + pickupLeg * 60_000) : null;
      const deliveredAt = status === "delivered" && pickedUpAt ? new Date(pickedUpAt.getTime() + Math.max(6, (q.etaMinutes - 12) * between(0.6, 1.25)) * 60_000) : null;
      const cancelledAt = cancelled ? t(between(3, 15)) : null;
      const digital = method !== "cash";
      const paymentStatus = cancelled ? (digital ? "refunded" : "unpaid") : digital || status === "delivered" ? "paid" : "unpaid";
      const paymentRef = digital ? `${method.toUpperCase().replace("_", "")}-${Math.floor(between(1e8, 1e9))}` : null;

      const res = insOrder.run(
        code(), cancelled ? "cancelled" : status, cls, size, pick(ITEMS[size]), size === "household" ? 1500 : Math.round(between(0.3, vc.maxWeightKg * 0.6) * 10) / 10,
        size === "large" || rand() < 0.15 ? 1 : 0, helpers, floorsPickup, floorsDropoff,
        fromArea.en, pick(LANDMARKS), from.lat, from.lng, toArea.en, pick(LANDMARKS), to.lat, to.lng,
        sender.name, sender.phone, recipient.name, recipient.phone, "", distanceKm, q.etaMinutes, q.total, JSON.stringify(q.lines),
        method, paymentStatus, paymentRef, String(Math.floor(between(1000, 9999))), null, cancelled && !assignedAt ? null : driver?.id ?? null,
        iso(createdAt), cancelled ? null : assignedAt && iso(assignedAt), pickedUpAt && iso(pickedUpAt), deliveredAt && iso(deliveredAt),
        cancelledAt && iso(cancelledAt), cancelled ? pick(CANCEL_REASONS) : null,
        status === "delivered" && rand() < 0.6 ? weighted([[5, 70], [4, 24], [3, 6]]) : null,
      );
      const orderId = Number(res.lastInsertRowid);
      const ev = (type: string, message: string, actor: string, at: Date) => insEvent.run(orderId, type, message, actor, iso(at));
      ev("created", `Order placed for ${vc.name.toLowerCase()} delivery`, "customer", createdAt);
      if (digital) {
        insPayment.run(orderId, method, paymentRef, q.total, cancelled ? "refunded" : "paid", iso(createdAt), iso(createdAt));
        ev("payment", `Paid ${q.total} ETB via ${method.replace("_", " ")}`, "system", createdAt);
      }
      if (cancelled) {
        ev("cancelled", "Order cancelled", "ops", cancelledAt!);
        return;
      }
      const driverName = driver ? FLEET[drivers.indexOf(driver)][0] : "";
      if (assignedAt) ev("assigned", `Assigned to ${driverName}`, "dispatch", assignedAt);
      if (assignedAt && reachedStatus("en_route_pickup")) ev("en_route_pickup", `${driverName} is heading to pickup`, "rider", new Date(assignedAt.getTime() + 60_000));
      if (pickedUpAt) ev("picked_up", "Package picked up", "rider", pickedUpAt);
      if (deliveredAt) ev("delivered", "Delivered and confirmed with code", "rider", deliveredAt);

      if (forcedStatus && driver) {
        // place the rider somewhere plausible for its current leg
        const p = forcedStatus === "picked_up"
          ? { lat: from.lat + (to.lat - from.lat) * between(0.2, 0.7), lng: from.lng + (to.lng - from.lng) * between(0.2, 0.7) }
          : { lat: from.lat + between(-0.012, 0.012), lng: from.lng + between(-0.012, 0.012) };
        driverBusy.set(driver.id, p);
      }
    };

    const addisOffset = 3 * 3600_000;
    for (let daysAgo = 29; daysAgo >= 0; daysAgo--) {
      const dayStartAddis = new Date(now.getTime() + addisOffset);
      dayStartAddis.setUTCHours(0, 0, 0, 0);
      const dayStart = dayStartAddis.getTime() - addisOffset - daysAgo * 24 * 3600_000;
      const weekday = new Date(dayStart + addisOffset).getUTCDay();
      const growth = 1 + (29 - daysAgo) * 0.012;
      const n = Math.round((weekday === 0 ? 10 : 22 + rand() * 10) * growth);
      for (let i = 0; i < n; i++) {
        const hour = weighted([[7, 2], [8, 5], [9, 7], [10, 8], [11, 8], [12, 6], [13, 6], [14, 8], [15, 8], [16, 7], [17, 5], [18, 3], [19, 2]]);
        const at = new Date(dayStart + (hour + rand()) * 3600_000);
        // finished orders must have been created well before now
        if (at.getTime() > now.getTime() - 3 * 3600_000) continue;
        makeOrder(at);
      }
    }

    // live orders in the last hour, in every stage of the pipeline
    const live: OrderStatus[] = ["placed", "placed", "placed", "placed", "assigned", "assigned", "en_route_pickup", "en_route_pickup", "picked_up", "picked_up", "picked_up"];
    live.forEach((s, i) => makeOrder(new Date(now.getTime() - (70 - i * 6) * 60_000), s));

    const updDriver = db.prepare("UPDATE drivers SET status='busy', lat=?, lng=? WHERE id=?");
    for (const [id, p] of driverBusy) updDriver.run(p.lat, p.lng, id);

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

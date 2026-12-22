import "server-only";
import { db, nowIso, tx } from "./db";
import { getDriver, getVehicleClass, refreshDriverStatus } from "./fleet";
import { displayPhone, formatBirr } from "./format";
import { inServiceArea, roadDistanceKm } from "./geo";
import { appUrl, sendSms } from "./notify";
import { orderCode, otp } from "./passwords";
import { classCanCarry, quote } from "./pricing";
import type { Order, OrderEvent, OrderStatus, PackageSize, PaymentMethod, Place, VehicleClass } from "./types";
import { ACTIVE_STATUSES } from "./types";

export type Row = Record<string, unknown>;

export class OrderError extends Error {}

export function toOrder(r: Row): Order {
  return {
    id: r.id as number,
    code: r.code as string,
    status: r.status as OrderStatus,
    vehicleClass: r.vehicle_class as VehicleClass,
    packageSize: r.package_size as PackageSize,
    itemDescription: r.item_description as string,
    weightKg: r.weight_kg as number,
    fragile: !!r.fragile,
    helpers: r.helpers as number,
    floorsPickup: r.floors_pickup as number,
    floorsDropoff: r.floors_dropoff as number,
    pickup: { label: r.pickup_label as string, details: r.pickup_details as string, lat: r.pickup_lat as number, lng: r.pickup_lng as number },
    dropoff: { label: r.dropoff_label as string, details: r.dropoff_details as string, lat: r.dropoff_lat as number, lng: r.dropoff_lng as number },
    senderName: r.sender_name as string,
    senderPhone: r.sender_phone as string,
    recipientName: r.recipient_name as string,
    recipientPhone: r.recipient_phone as string,
    notes: r.notes as string,
    distanceKm: r.distance_km as number,
    etaMinutes: r.eta_minutes as number,
    price: r.price as number,
    priceBreakdown: JSON.parse(r.price_breakdown as string),
    paymentMethod: r.payment_method as PaymentMethod,
    paymentStatus: r.payment_status as Order["paymentStatus"],
    paymentRef: (r.payment_ref as string | null) ?? null,
    deliveryOtp: r.delivery_otp as string,
    scheduledFor: (r.scheduled_for as string | null) ?? null,
    driverId: (r.driver_id as number | null) ?? null,
    createdAt: r.created_at as string,
    assignedAt: (r.assigned_at as string | null) ?? null,
    pickedUpAt: (r.picked_up_at as string | null) ?? null,
    deliveredAt: (r.delivered_at as string | null) ?? null,
    cancelledAt: (r.cancelled_at as string | null) ?? null,
    cancelReason: (r.cancel_reason as string | null) ?? null,
    rating: (r.rating as number | null) ?? null,
  };
}

export function getOrderByCode(code: string): Order | null {
  const r = db().prepare("SELECT * FROM orders WHERE code = ?").get(code.trim().toUpperCase()) as Row | undefined;
  return r ? toOrder(r) : null;
}

export function getOrder(id: number): Order | null {
  const r = db().prepare("SELECT * FROM orders WHERE id = ?").get(id) as Row | undefined;
  return r ? toOrder(r) : null;
}

export interface OrderFilter {
  status?: OrderStatus | "active" | "all";
  vehicleClass?: VehicleClass;
  q?: string;
  limit?: number;
  offset?: number;
}

export function listOrders(f: OrderFilter = {}): { orders: Order[]; total: number } {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (f.status === "active") {
    where.push(`status IN (${ACTIVE_STATUSES.map(() => "?").join(",")})`);
    params.push(...ACTIVE_STATUSES);
  } else if (f.status && f.status !== "all") {
    where.push("status = ?");
    params.push(f.status);
  }
  if (f.vehicleClass) {
    where.push("vehicle_class = ?");
    params.push(f.vehicleClass);
  }
  if (f.q) {
    const like = `%${f.q.trim()}%`;
    where.push("(code LIKE ? OR sender_name LIKE ? OR recipient_name LIKE ? OR sender_phone LIKE ? OR recipient_phone LIKE ? OR item_description LIKE ?)");
    params.push(like, like, like, like, like, like);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const { n } = db().prepare(`SELECT COUNT(*) AS n FROM orders ${clause}`).get(...params) as { n: number };
  const rows = db()
    .prepare(`SELECT * FROM orders ${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .all(...params, f.limit ?? 50, f.offset ?? 0) as Row[];
  return { orders: rows.map(toOrder), total: n };
}

export function listDriverJobs(driverId: number, kind: "active" | "done"): Order[] {
  const rows =
    kind === "active"
      ? db()
          .prepare(
            `SELECT * FROM orders WHERE driver_id = ? AND status IN ('assigned','en_route_pickup','picked_up')
             ORDER BY CASE status WHEN 'picked_up' THEN 0 WHEN 'en_route_pickup' THEN 1 ELSE 2 END, assigned_at`,
          )
          .all(driverId)
      : db()
          .prepare("SELECT * FROM orders WHERE driver_id = ? AND status = 'delivered' ORDER BY delivered_at DESC LIMIT 30")
          .all(driverId);
  return (rows as Row[]).map(toOrder);
}

export function listEvents(orderId: number): OrderEvent[] {
  const rows = db().prepare("SELECT * FROM order_events WHERE order_id = ? ORDER BY id").all(orderId) as Row[];
  return rows.map((r) => ({
    id: r.id as number,
    orderId: r.order_id as number,
    type: r.type as string,
    message: r.message as string,
    actor: r.actor as string,
    createdAt: r.created_at as string,
  }));
}

export function addEvent(orderId: number, type: string, message: string, actor: string) {
  db().prepare("INSERT INTO order_events (order_id, type, message, actor, created_at) VALUES (?, ?, ?, ?, ?)").run(orderId, type, message, actor, nowIso());
}

// ---------------------------------------------------------------------------
// Quoting & creation
// ---------------------------------------------------------------------------

export interface QuoteRequest {
  vehicleClass: VehicleClass;
  packageSize: PackageSize;
  pickup: Pick<Place, "lat" | "lng">;
  dropoff: Pick<Place, "lat" | "lng">;
  helpers: number;
  floorsPickup: number;
  floorsDropoff: number;
}

export function priceOrder(req: QuoteRequest) {
  const vc = getVehicleClass(req.vehicleClass);
  if (!vc || !vc.active) throw new OrderError("This vehicle type is not available right now.");
  if (!classCanCarry(vc.id, req.packageSize)) throw new OrderError(`A ${vc.name.toLowerCase()} can't carry this size. Pick a bigger vehicle.`);
  for (const p of [req.pickup, req.dropoff]) {
    if (!inServiceArea(p.lat, p.lng)) throw new OrderError("We currently deliver within Addis Ababa only.");
  }
  const distanceKm = Math.max(0.5, roadDistanceKm(req.pickup.lat, req.pickup.lng, req.dropoff.lat, req.dropoff.lng));
  if (distanceKm > vc.maxDistanceKm) {
    throw new OrderError(`${vc.name} deliveries are limited to ${vc.maxDistanceKm} km. This trip is about ${distanceKm.toFixed(1)} km.`);
  }
  const helpers = vc.helperFee > 0 ? req.helpers : 0;
  const q = quote({ vehicle: vc, distanceKm, helpers, floorsPickup: req.floorsPickup, floorsDropoff: req.floorsDropoff });
  return { vehicle: vc, distanceKm, helpers, ...q };
}

export interface CreateOrderInput extends QuoteRequest {
  pickup: Place;
  dropoff: Place;
  itemDescription: string;
  weightKg: number;
  fragile: boolean;
  senderName: string;
  senderPhone: string;
  recipientName: string;
  recipientPhone: string;
  notes: string;
  paymentMethod: PaymentMethod;
  scheduledFor: string | null;
}

export function createOrder(input: CreateOrderInput): Order {
  const priced = priceOrder(input);
  const cash = input.paymentMethod === "cash";
  const status: OrderStatus = cash ? "placed" : "pending_payment";
  const code = orderCode();
  const res = db()
    .prepare(
      `INSERT INTO orders (code,status,vehicle_class,package_size,item_description,weight_kg,fragile,helpers,floors_pickup,floors_dropoff,
        pickup_label,pickup_details,pickup_lat,pickup_lng,dropoff_label,dropoff_details,dropoff_lat,dropoff_lng,
        sender_name,sender_phone,recipient_name,recipient_phone,notes,distance_km,eta_minutes,price,price_breakdown,
        payment_method,payment_status,delivery_otp,scheduled_for,created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'unpaid',?,?,?)`,
    )
    .run(
      code, status, input.vehicleClass, input.packageSize, input.itemDescription, input.weightKg, input.fragile ? 1 : 0,
      priced.helpers, input.floorsPickup, input.floorsDropoff,
      input.pickup.label, input.pickup.details, input.pickup.lat, input.pickup.lng,
      input.dropoff.label, input.dropoff.details, input.dropoff.lat, input.dropoff.lng,
      input.senderName, input.senderPhone, input.recipientName, input.recipientPhone, input.notes,
      priced.distanceKm, priced.etaMinutes, priced.total, JSON.stringify(priced.lines),
      input.paymentMethod, otp(), input.scheduledFor, nowIso(),
    );
  const id = Number(res.lastInsertRowid);
  addEvent(id, "created", `Order placed for ${priced.vehicle.name.toLowerCase()} delivery`, "customer");
  const order = getOrder(id)!;
  if (cash) notifyPlaced(order);
  return order;
}

function notifyPlaced(o: Order) {
  sendSms(
    o.senderPhone,
    `Tolo: order ${o.code} confirmed, ${formatBirr(o.price)}. We're finding a rider. Track: ${appUrl(`/track/${o.code}`)}`,
    o.id,
  );
  sendSms(
    o.recipientPhone,
    `Tolo: ${o.senderName} is sending you "${o.itemDescription}". Give the rider code ${o.deliveryOtp} on delivery. Track: ${appUrl(`/track/${o.code}`)}`,
    o.id,
  );
}

/** Called by the payment layer once money is confirmed. Idempotent. */
export function markOrderPaid(orderId: number, ref: string, provider: string) {
  const o = getOrder(orderId);
  if (!o || o.paymentStatus === "paid") return o;
  db()
    .prepare(`UPDATE orders SET payment_status='paid', payment_ref=?, status = CASE WHEN status='pending_payment' THEN 'placed' ELSE status END WHERE id=?`)
    .run(ref, orderId);
  addEvent(orderId, "payment", `Paid ${formatBirr(o.price)} via ${provider.replace("_", " ")}`, "system");
  const updated = getOrder(orderId)!;
  if (o.status === "pending_payment") notifyPlaced(updated);
  return updated;
}

// ---------------------------------------------------------------------------
// Lifecycle transitions
// ---------------------------------------------------------------------------

export function assignOrder(orderId: number, driverId: number, actor: string) {
  tx(() => {
    const o = getOrder(orderId);
    const d = getDriver(driverId);
    if (!o) throw new OrderError("Order not found.");
    if (!d || !d.active) throw new OrderError("Rider not found.");
    if (!["placed", "assigned", "en_route_pickup"].includes(o.status)) throw new OrderError(`Can't assign an order that is ${o.status.replace(/_/g, " ")}.`);
    if (d.vehicleClass !== o.vehicleClass) throw new OrderError(`This order needs a ${o.vehicleClass}, ${d.name} rides a ${d.vehicleClass}.`);
    if (d.status === "offline") throw new OrderError(`${d.name} is offline.`);
    const previous = o.driverId;
    db().prepare("UPDATE orders SET driver_id=?, status='assigned', assigned_at=? WHERE id=?").run(driverId, nowIso(), orderId);
    addEvent(orderId, "assigned", previous && previous !== driverId ? `Reassigned to ${d.name}` : `Assigned to ${d.name}`, actor);
    refreshDriverStatus(driverId);
    if (previous && previous !== driverId) refreshDriverStatus(previous);
  });
  const o = getOrder(orderId)!;
  const d = getDriver(driverId)!;
  sendSms(d.phone, `Tolo job ${o.code}: pickup at ${o.pickup.label} (${o.pickup.details}). ${o.distanceKm} km, ${o.itemDescription}. Open the rider app to accept.`, orderId);
}

export function unassignOrder(orderId: number, actor: string, reason = "Returned to queue", eventType = "unassigned") {
  tx(() => {
    const o = getOrder(orderId);
    if (!o) throw new OrderError("Order not found.");
    if (!["assigned", "en_route_pickup"].includes(o.status)) throw new OrderError("Only orders that haven't been picked up can be returned to the queue.");
    db().prepare("UPDATE orders SET driver_id=NULL, status='placed', assigned_at=NULL WHERE id=?").run(orderId);
    addEvent(orderId, eventType, reason, actor);
    if (o.driverId) refreshDriverStatus(o.driverId);
  });
}

function requireDriverJob(orderId: number, driverId: number) {
  const o = getOrder(orderId);
  if (!o || o.driverId !== driverId) throw new OrderError("This job is not assigned to you.");
  return o;
}

export function riderAccept(orderId: number, driverId: number) {
  const o = requireDriverJob(orderId, driverId);
  if (o.status !== "assigned") throw new OrderError("Job already accepted.");
  db().prepare("UPDATE orders SET status='en_route_pickup' WHERE id=?").run(orderId);
  const d = getDriver(driverId)!;
  addEvent(orderId, "en_route_pickup", `${d.name} is heading to pickup`, "rider");
  sendSms(o.senderPhone, `Tolo ${o.code}: ${d.name} (${d.plate}, ${displayPhone(d.phone)}) is on the way to pick up.`, orderId);
}

export function riderDecline(orderId: number, driverId: number) {
  const o = requireDriverJob(orderId, driverId);
  if (o.status !== "assigned") throw new OrderError("You can only decline before accepting.");
  const d = getDriver(driverId)!;
  unassignOrder(orderId, `rider:${driverId}`, `${d.name} declined the job`, "declined");
}

export function riderPickedUp(orderId: number, driverId: number) {
  const o = requireDriverJob(orderId, driverId);
  if (!["assigned", "en_route_pickup"].includes(o.status)) throw new OrderError("Job is not waiting for pickup.");
  db().prepare("UPDATE orders SET status='picked_up', picked_up_at=? WHERE id=?").run(nowIso(), orderId);
  addEvent(orderId, "picked_up", "Package picked up", "rider");
  sendSms(o.recipientPhone, `Tolo ${o.code}: your delivery is on the way. Share code ${o.deliveryOtp} with the rider on arrival.`, orderId);
}

export function riderDelivered(orderId: number, driverId: number, code: string, cashCollected: boolean) {
  const o = requireDriverJob(orderId, driverId);
  if (o.status !== "picked_up") throw new OrderError("Mark the package as picked up first.");
  if (code.trim() !== o.deliveryOtp) throw new OrderError("That delivery code doesn't match. Ask the recipient to check their SMS.");
  if (o.paymentMethod === "cash" && o.paymentStatus !== "paid" && !cashCollected) {
    throw new OrderError(`Confirm you collected ${formatBirr(o.price)} in cash.`);
  }
  tx(() => {
    db()
      .prepare(`UPDATE orders SET status='delivered', delivered_at=?, payment_status = CASE WHEN payment_method='cash' THEN 'paid' ELSE payment_status END WHERE id=?`)
      .run(nowIso(), orderId);
    addEvent(orderId, "delivered", "Delivered and confirmed with code", "rider");
    if (o.paymentMethod === "cash" && o.paymentStatus !== "paid") addEvent(orderId, "payment", `Cash ${formatBirr(o.price)} collected by rider`, "rider");
    refreshDriverStatus(driverId);
  });
  sendSms(o.senderPhone, `Tolo ${o.code}: delivered to ${o.recipientName}. Thanks for using Tolo! Rate your rider: ${appUrl(`/track/${o.code}`)}`, orderId);
}

export function cancelOrder(orderId: number, actor: string, reason: string) {
  const o = getOrder(orderId);
  if (!o) throw new OrderError("Order not found.");
  if (!["pending_payment", "placed", "assigned", "en_route_pickup"].includes(o.status)) {
    throw new OrderError("This order can no longer be cancelled.");
  }
  tx(() => {
    const refund = o.paymentStatus === "paid" && o.paymentMethod !== "cash";
    db()
      .prepare(`UPDATE orders SET status='cancelled', cancelled_at=?, cancel_reason=?, payment_status = CASE WHEN ? THEN 'refunded' ELSE payment_status END WHERE id=?`)
      .run(nowIso(), reason, refund ? 1 : 0, orderId);
    addEvent(orderId, "cancelled", reason, actor);
    if (refund) {
      db().prepare("UPDATE payments SET status='refunded' WHERE order_id=? AND status='paid'").run(orderId);
      addEvent(orderId, "refund", `Refund of ${formatBirr(o.price)} issued to ${o.paymentMethod.replace("_", " ")}`, "system");
    }
    if (o.driverId) refreshDriverStatus(o.driverId);
  });
  if (o.status !== "pending_payment") sendSms(o.senderPhone, `Tolo ${o.code} was cancelled: ${reason}.`, orderId);
}

export function rateOrder(code: string, rating: number) {
  const o = getOrderByCode(code);
  if (!o || o.status !== "delivered") throw new OrderError("You can rate an order once it's delivered.");
  if (o.rating) throw new OrderError("Already rated. Thank you!");
  db().prepare("UPDATE orders SET rating=? WHERE id=?").run(Math.min(5, Math.max(1, Math.round(rating))), o.id);
  addEvent(o.id, "rated", `Customer rated ${rating}/5`, "customer");
}

/** Riders who declined this order; auto-dispatch won't offer it to them again. */
export function declinedBy(orderId: number): Set<number> {
  const rows = db().prepare("SELECT actor FROM order_events WHERE order_id = ? AND type = 'declined'").all(orderId) as { actor: string }[];
  return new Set(rows.map((r) => Number(r.actor.split(":")[1])).filter(Boolean));
}

export function ordersForPhone(phone: string, limit = 20): Order[] {
  const rows = db().prepare("SELECT * FROM orders WHERE sender_phone = ? ORDER BY created_at DESC LIMIT ?").all(phone, limit) as Row[];
  return rows.map(toOrder);
}

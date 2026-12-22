/**
 * JSON API for the Tolo Android app. Bearer tokens instead of cookies.
 *
 *   Customer                                   Rider
 *   POST /auth/code      {phone}               POST /rider/login        {login,password}
 *   POST /auth/verify    {phone,code}          GET  /rider/me
 *   GET  /me                                   POST /rider/online       {online}
 *   PATCH /me            {name}                POST /rider/location     {lat,lng}
 *   GET  /orders                               GET  /rider/jobs
 *   POST /orders         order payload         POST /rider/jobs/:id/accept|decline|pickup
 *   GET  /orders/:code                         POST /rider/jobs/:id/deliver {code,cashCollected}
 *   POST /orders/:code/cancel                  POST /logout
 *   POST /orders/:code/rate {rating}
 *   POST /places  DELETE /places/:id
 *   GET  /config  (vehicle classes, payment methods)
 */
import { z } from "zod";
import { issueStaffToken, revokeToken, userForToken } from "@/lib/auth";
import { AccountError, customerForToken, customerOrders, customerStats, deletePlace, listPlaces, requestCode, savePlace, updateCustomerName, verifyCodeForToken } from "@/lib/customers";
import { autoAssign, autoDispatchEnabled, dispatchQueue } from "@/lib/dispatch";
import { getDriver, getDriverByUser, listVehicleClasses, setDriverAvailability, updateDriverLocation } from "@/lib/fleet";
import { inServiceArea } from "@/lib/geo";
import { appUrl } from "@/lib/notify";
import { cancelOrder, createOrder, getOrder, getOrderByCode, listDriverJobs, listEvents, OrderError, rateOrder, riderAccept, riderDecline, riderDelivered, riderPickedUp } from "@/lib/orders";
import { startCheckout } from "@/lib/payments";
import { PACKAGE_SIZE_INFO } from "@/lib/pricing";
import type { Order } from "@/lib/types";
import { firstError, orderSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ path: string[] }> };

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const bearer = (req: Request) => req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || null;
async function body<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, firstError(parsed.error));
  return parsed.data;
}
function customerOf(req: Request) {
  const c = customerForToken(bearer(req));
  if (!c) throw new HttpError(401, "Please sign in again.");
  return c;
}
function riderOf(req: Request) {
  const user = userForToken(bearer(req));
  if (!user || user.role !== "rider") throw new HttpError(401, "Please sign in again.");
  const driver = getDriverByUser(user.id);
  if (!driver || !driver.active) throw new HttpError(403, "Your rider account is not active. Contact dispatch.");
  return { user, driver };
}

/** What a customer may see about an order (no internal fields, OTP only for the sender or recipient). */
function publicOrder(o: Order, viewerPhone?: string) {
  const d = o.driverId ? getDriver(o.driverId) : null;
  const canSeeCode = viewerPhone && (viewerPhone === o.senderPhone || viewerPhone === o.recipientPhone);
  return {
    code: o.code,
    status: o.status,
    vehicleClass: o.vehicleClass,
    packageSize: o.packageSize,
    itemDescription: o.itemDescription,
    pickup: o.pickup,
    dropoff: o.dropoff,
    senderName: o.senderName,
    recipientName: o.recipientName,
    recipientPhone: o.recipientPhone,
    distanceKm: o.distanceKm,
    etaMinutes: o.etaMinutes,
    price: o.price,
    priceBreakdown: o.priceBreakdown,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    deliveryCode: canSeeCode ? o.deliveryOtp : null,
    scheduledFor: o.scheduledFor,
    createdAt: o.createdAt,
    pickedUpAt: o.pickedUpAt,
    deliveredAt: o.deliveredAt,
    rating: o.rating,
    direction: viewerPhone ? (viewerPhone === o.senderPhone ? "sent" : "incoming") : undefined,
    driver: d ? { name: d.name, phone: d.phone, plate: d.plate, vehicleModel: d.vehicleModel, lat: d.lat, lng: d.lng, locationAt: d.locationAt } : null,
  };
}

function riderJob(o: Order) {
  return {
    id: o.id,
    code: o.code,
    status: o.status,
    vehicleClass: o.vehicleClass,
    packageSize: o.packageSize,
    itemDescription: o.itemDescription,
    weightKg: o.weightKg,
    fragile: o.fragile,
    helpers: o.helpers,
    floorsPickup: o.floorsPickup,
    floorsDropoff: o.floorsDropoff,
    pickup: o.pickup,
    dropoff: o.dropoff,
    senderName: o.senderName,
    senderPhone: o.senderPhone,
    recipientName: o.recipientName,
    recipientPhone: o.recipientPhone,
    notes: o.notes,
    distanceKm: o.distanceKm,
    price: o.price,
    collectCash: o.paymentMethod === "cash" && o.paymentStatus !== "paid",
    scheduledFor: o.scheduledFor,
    createdAt: o.createdAt,
    deliveredAt: o.deliveredAt,
  };
}

async function handle(req: Request, ctx: Ctx): Promise<Response> {
  const { path } = await ctx.params;
  const route = `${req.method} /${path.join("/")}`;
  const seg = path;

  // ---------- public ----------
  if (route === "GET /config") {
    return json({
      vehicleClasses: listVehicleClasses({ activeOnly: true }),
      packageSizes: PACKAGE_SIZE_INFO,
      paymentMethods: ["telebirr", "cbe_birr", "chapa", "cash"],
    });
  }

  // ---------- customer auth ----------
  if (route === "POST /auth/code") {
    const { phone } = await body(req, z.object({ phone: z.string() }));
    return json(requestCode(phone));
  }
  if (route === "POST /auth/verify") {
    const { phone, code } = await body(req, z.object({ phone: z.string(), code: z.string() }));
    const { customer, token } = verifyCodeForToken(phone, code);
    return json({ token, customer });
  }
  if (route === "POST /logout") {
    const t = bearer(req);
    if (t) revokeToken(t);
    return json({ ok: true });
  }

  // ---------- customer ----------
  if (route === "GET /me") {
    const c = customerOf(req);
    return json({ customer: c, stats: customerStats(c.phone), places: listPlaces(c.id) });
  }
  if (route === "PATCH /me") {
    const c = customerOf(req);
    const { name } = await body(req, z.object({ name: z.string() }));
    updateCustomerName(c.id, name);
    return json({ ok: true });
  }
  if (route === "POST /places") {
    const c = customerOf(req);
    const p = await body(req, z.object({ tag: z.string(), label: z.string(), context: z.string().default(""), details: z.string().default(""), lat: z.number(), lng: z.number() }));
    savePlace(c.id, p);
    return json({ places: listPlaces(c.id) });
  }
  if (req.method === "DELETE" && seg[0] === "places" && seg[1]) {
    const c = customerOf(req);
    deletePlace(c.id, Number(seg[1]));
    return json({ places: listPlaces(c.id) });
  }
  if (route === "GET /orders") {
    const c = customerOf(req);
    return json({ orders: customerOrders(c.phone).map((o) => publicOrder(o, c.phone)) });
  }
  if (route === "POST /orders") {
    const c = customerOf(req);
    const parsed = orderSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, firstError(parsed.error));
    const order = createOrder(parsed.data);
    let checkoutUrl: string | null = null;
    if (order.paymentMethod === "cash") {
      if (autoDispatchEnabled()) autoAssign(order.id);
    } else {
      const url = await startCheckout(order);
      checkoutUrl = url.startsWith("http") ? url : appUrl(url);
    }
    return json({ order: publicOrder(getOrder(order.id)!, c.phone), checkoutUrl }, 201);
  }
  if (seg[0] === "orders" && seg[1]) {
    const c = customerOf(req);
    const o = getOrderByCode(seg[1]);
    if (!o || (o.senderPhone !== c.phone && o.recipientPhone !== c.phone)) throw new HttpError(404, "Order not found.");
    if (req.method === "GET" && seg.length === 2) {
      return json({ order: publicOrder(o, c.phone), events: listEvents(o.id).map((e) => ({ type: e.type, message: e.message, createdAt: e.createdAt })) });
    }
    if (route === `POST /orders/${seg[1]}/cancel`) {
      if (o.senderPhone !== c.phone) throw new HttpError(403, "Only the sender can cancel.");
      if (!["pending_payment", "placed", "assigned"].includes(o.status)) throw new HttpError(409, "This order can't be cancelled any more. Call dispatch.");
      cancelOrder(o.id, "customer", "Cancelled by the customer");
      return json({ order: publicOrder(getOrder(o.id)!, c.phone) });
    }
    if (route === `POST /orders/${seg[1]}/rate`) {
      const { rating } = await body(req, z.object({ rating: z.number().int().min(1).max(5) }));
      rateOrder(o.code, rating);
      return json({ ok: true });
    }
    if (route === `POST /orders/${seg[1]}/pay`) {
      if (o.status !== "pending_payment") return json({ checkoutUrl: null });
      const url = await startCheckout(o);
      return json({ checkoutUrl: url.startsWith("http") ? url : appUrl(url) });
    }
  }

  // ---------- rider ----------
  if (route === "POST /rider/login") {
    const { login, password } = await body(req, z.object({ login: z.string(), password: z.string() }));
    const res = issueStaffToken(login, password);
    if (!res || res.user.role !== "rider") throw new HttpError(401, "Wrong phone number or password.");
    const driver = getDriverByUser(res.user.id);
    if (!driver?.active) throw new HttpError(403, "Your rider account is not active. Contact dispatch.");
    return json({ token: res.token, driver });
  }
  if (route === "GET /rider/me") {
    const { driver } = riderOf(req);
    const done = listDriverJobs(driver.id, "done");
    const today = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
    const todays = done.filter((o) => o.status === "delivered" && o.deliveredAt && new Date(Date.parse(o.deliveredAt) + 3 * 3600_000).toISOString().slice(0, 10) === today);
    return json({
      driver,
      today: { deliveries: todays.length, earnings: todays.reduce((s, o) => s + o.price, 0) },
    });
  }
  if (route === "POST /rider/online") {
    const { driver } = riderOf(req);
    const { online } = await body(req, z.object({ online: z.boolean() }));
    setDriverAvailability(driver.id, online);
    if (online && autoDispatchEnabled()) dispatchQueue();
    return json({ driver: getDriver(driver.id) });
  }
  if (route === "POST /rider/location") {
    const { driver } = riderOf(req);
    const { lat, lng } = await body(req, z.object({ lat: z.number(), lng: z.number() }));
    if (driver.status === "offline") return json({ ok: false, reason: "offline" });
    if (!inServiceArea(lat, lng)) return json({ ok: false, reason: "outside_service_area" });
    updateDriverLocation(driver.id, lat, lng);
    return json({ ok: true });
  }
  if (route === "GET /rider/jobs") {
    const { driver } = riderOf(req);
    return json({ active: listDriverJobs(driver.id, "active").map(riderJob), done: listDriverJobs(driver.id, "done").slice(0, 30).map(riderJob) });
  }
  if (seg[0] === "rider" && seg[1] === "jobs" && seg[2] && seg[3] && req.method === "POST") {
    const { driver } = riderOf(req);
    const id = Number(seg[2]);
    const o = getOrder(id);
    if (!o || o.driverId !== driver.id) throw new HttpError(404, "This job isn't assigned to you.");
    switch (seg[3]) {
      case "accept":
        riderAccept(id, driver.id);
        break;
      case "decline":
        riderDecline(id, driver.id);
        if (autoDispatchEnabled()) dispatchQueue();
        return json({ ok: true });
      case "pickup":
        riderPickedUp(id, driver.id);
        break;
      case "deliver": {
        const { code, cashCollected } = await body(req, z.object({ code: z.string(), cashCollected: z.boolean().default(false) }));
        riderDelivered(id, driver.id, code, cashCollected);
        if (autoDispatchEnabled()) dispatchQueue();
        break;
      }
      default:
        throw new HttpError(404, "Unknown action.");
    }
    return json({ job: riderJob(getOrder(id)!) });
  }

  throw new HttpError(404, `No route for ${route}`);
}

async function run(req: Request, ctx: Ctx) {
  try {
    return await handle(req, ctx);
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    if (err instanceof OrderError || err instanceof AccountError) return json({ error: err.message }, 422);
    console.error("api/v1", err);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
}

export { run as GET, run as POST, run as PATCH, run as DELETE };

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { setSetting } from "@/lib/db";
import { autoAssign, dispatchQueue } from "@/lib/dispatch";
import { createDriver, resetDriverPassword, updateDriver, updateVehicleClass } from "@/lib/fleet";
import { assignOrder, cancelOrder, unassignOrder } from "@/lib/orders";
import { VEHICLE_CLASSES } from "@/lib/types";
import { phoneSchema } from "@/lib/validation";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

async function staffRun(fn: (actor: string) => string | void, admin = false): Promise<ActionResult> {
  const user = await requireStaff();
  if (admin && user.role !== "admin") return { ok: false, error: "Only admins can change this." };
  try {
    const message = fn(user.name);
    revalidatePath("/ops", "layout");
    return { ok: true, message: message || undefined };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export async function assignAction(orderId: number, driverId: number) {
  return staffRun((actor) => assignOrder(orderId, driverId, actor));
}

export async function autoAssignAction(orderId: number) {
  return staffRun(() => {
    const d = autoAssign(orderId);
    if (!d) throw new Error("No available rider nearby. Assign one manually or widen the dispatch radius.");
    return `Assigned to ${d.name}`;
  });
}

export async function dispatchQueueAction() {
  return staffRun(() => {
    const { assigned, waiting } = dispatchQueue();
    return assigned ? `Assigned ${assigned} order${assigned > 1 ? "s" : ""}${waiting ? `, ${waiting} still waiting` : ""}.` : "No riders available for the waiting orders.";
  });
}

export async function unassignAction(orderId: number) {
  return staffRun((actor) => unassignOrder(orderId, actor, `Returned to queue by ${actor}`));
}

export async function cancelAction(orderId: number, reason: string) {
  return staffRun((actor) => cancelOrder(orderId, actor, reason.trim() || "Cancelled by operations"));
}

export async function setAutoDispatch(on: boolean) {
  return staffRun(() => {
    setSetting("auto_dispatch", on ? "1" : "0");
    if (on) dispatchQueue();
  });
}

export async function setDispatchRadius(km: number) {
  return staffRun(() => setSetting("dispatch_radius_km", String(Math.min(50, Math.max(1, Math.round(km))))), true);
}

const driverSchema = z.object({
  name: z.string().trim().min(2, "Enter the rider's full name").max(60),
  phone: phoneSchema,
  vehicleClass: z.enum(VEHICLE_CLASSES),
  plate: z.string().trim().min(2, "Enter a plate or fleet ID").max(20),
  vehicleModel: z.string().trim().max(60).default(""),
});

export async function saveDriver(_: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const raw = Object.fromEntries(formData);
  const parsed = driverSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const id = Number(raw.id || 0);
  if (id) {
    return staffRun(() => {
      updateDriver(id, { ...parsed.data, active: raw.active === "on" });
      return "Rider updated.";
    }, true);
  }
  const password = String(raw.password ?? "");
  if (password.length < 6) return { ok: false, error: "Set a password of at least 6 characters." };
  return staffRun(() => {
    createDriver(parsed.data, password);
    return `${parsed.data.name} added. They can sign in with their phone number.`;
  }, true);
}

export async function resetPasswordAction(driverId: number, password: string) {
  if (password.length < 6) return { ok: false, error: "Password must be at least 6 characters." } as ActionResult;
  return staffRun(() => {
    resetDriverPassword(driverId, password);
    return "Password reset. The rider has been signed out.";
  }, true);
}

const num = (min: number, max: number) => z.coerce.number().min(min).max(max);
const pricingSchema = z.object({
  id: z.enum(VEHICLE_CLASSES),
  name: z.string().trim().min(2).max(40),
  description: z.string().trim().max(200),
  maxWeightKg: num(0.1, 50000),
  maxDistanceKm: num(1, 500),
  baseFare: num(0, 100000),
  perKm: num(0, 10000),
  minFare: num(0, 100000),
  helperFee: num(0, 10000),
  perFloorFee: num(0, 10000),
  speedKmh: num(3, 120),
});

export async function savePricing(_: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const raw = Object.fromEntries(formData);
  const parsed = pricingSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: `${parsed.error.issues[0].path.join(".")}: ${parsed.error.issues[0].message}` };
  const { id, ...rest } = parsed.data;
  return staffRun(() => {
    updateVehicleClass(id, { ...rest, active: raw.active === "on" });
    return `${rest.name} pricing saved.`;
  }, true);
}

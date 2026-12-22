"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRider, signOut } from "@/lib/auth";
import { autoDispatchEnabled, dispatchQueue } from "@/lib/dispatch";
import { setDriverAvailability } from "@/lib/fleet";
import { OrderError, riderAccept, riderDecline, riderDelivered, riderPickedUp } from "@/lib/orders";

type Result = { ok: true } | { ok: false; error: string };

async function run(fn: (driverId: number) => void): Promise<Result> {
  const { driver } = await requireRider();
  try {
    fn(driver.id);
  } catch (err) {
    if (err instanceof OrderError || err instanceof Error) return { ok: false, error: err.message };
    throw err;
  }
  revalidatePath("/rider", "layout");
  return { ok: true };
}

export async function setOnline(online: boolean) {
  const res = await run((id) => setDriverAvailability(id, online));
  // A rider coming online may be the one a waiting order needs.
  if (res.ok && online && autoDispatchEnabled()) dispatchQueue();
  return res;
}

export async function acceptJob(orderId: number) {
  return run((id) => riderAccept(orderId, id));
}

export async function declineJob(orderId: number) {
  const res = await run((id) => riderDecline(orderId, id));
  if (res.ok && autoDispatchEnabled()) dispatchQueue();
  return res;
}

export async function markPickedUp(orderId: number) {
  return run((id) => riderPickedUp(orderId, id));
}

export async function completeDelivery(orderId: number, code: string, cashCollected: boolean) {
  const res = await run((id) => riderDelivered(orderId, id, code, cashCollected));
  if (res.ok && autoDispatchEnabled()) dispatchQueue();
  return res;
}

export async function logout() {
  await signOut();
  redirect("/login");
}

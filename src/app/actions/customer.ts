"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { autoAssign, autoDispatchEnabled } from "@/lib/dispatch";
import { LANG_COOKIE, type Lang } from "@/lib/i18n";
import { cancelOrder, createOrder, getOrder, getOrderByCode, OrderError, rateOrder } from "@/lib/orders";
import { approveSandboxPayment, failSandboxPayment, getPayment, startCheckout } from "@/lib/payments";
import { firstError, orderSchema, type OrderPayload } from "@/lib/validation";

export async function setLanguage(lang: Lang) {
  (await cookies()).set(LANG_COOKIE, lang === "am" ? "am" : "en", { path: "/", maxAge: 365 * 24 * 3600, sameSite: "lax" });
}

export type PlaceOrderResult = { ok: true; redirectTo: string } | { ok: false; error: string };

export async function placeOrder(payload: OrderPayload): Promise<PlaceOrderResult> {
  const parsed = orderSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  try {
    const order = createOrder(parsed.data);
    if (order.paymentMethod === "cash") {
      if (autoDispatchEnabled()) autoAssign(order.id);
      return { ok: true, redirectTo: `/track/${order.code}?new=1` };
    }
    return { ok: true, redirectTo: await startCheckout(order) };
  } catch (err) {
    if (err instanceof OrderError) return { ok: false, error: err.message };
    console.error("placeOrder failed", err);
    return { ok: false, error: "Something went wrong while booking. Please try again." };
  }
}

export async function retryPayment(code: string) {
  const order = getOrderByCode(code);
  if (!order || order.status !== "pending_payment") redirect(`/track/${code}`);
  redirect(await startCheckout(order));
}

export async function approvePayment(ref: string) {
  const order = approveSandboxPayment(ref);
  if (order && autoDispatchEnabled()) autoAssign(order.id);
  redirect(`/track/${order?.code ?? ""}?paid=1`);
}

export async function abandonPayment(ref: string) {
  const p = getPayment(ref);
  failSandboxPayment(ref);
  const order = p ? getOrder(p.orderId) : null;
  redirect(order ? `/track/${order.code}` : "/");
}

export async function customerCancel(code: string) {
  const order = getOrderByCode(code);
  if (!order) return { error: "Order not found." };
  if (!["pending_payment", "placed", "assigned"].includes(order.status)) {
    return { error: "Your rider is already on the way. Call support to cancel." };
  }
  try {
    cancelOrder(order.id, "customer", "Cancelled by customer");
  } catch (err) {
    return { error: (err as Error).message };
  }
  redirect(`/track/${code}`);
}

export async function submitRating(code: string, rating: number) {
  try {
    rateOrder(code, rating);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export async function findOrder(formData: FormData) {
  const code = String(formData.get("code") ?? "").trim().toUpperCase().replace(/^(?!TL-)/, "TL-");
  if (!getOrderByCode(code)) redirect(`/track?missing=${encodeURIComponent(code)}`);
  redirect(`/track/${code}`);
}

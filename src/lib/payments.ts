import "server-only";
import { randomBytes } from "node:crypto";
import { db, nowIso } from "./db";
import { appUrl } from "./notify";
import { getOrder, markOrderPaid } from "./orders";
import type { Order, PaymentMethod } from "./types";

/**
 * Payment gateway layer.
 *
 * - Chapa is integrated against its hosted-checkout API when CHAPA_SECRET_KEY
 *   is set (test keys work). Chapa itself can route to telebirr, CBE Birr,
 *   M-Pesa and cards, so it is the fastest path to production.
 * - telebirr and CBE Birr direct integrations need merchant onboarding and
 *   signed requests; until those credentials exist they run in sandbox mode,
 *   which mirrors the real redirect → callback flow with a local checkout page.
 */

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  telebirr: "telebirr",
  cbe_birr: "CBE Birr",
  chapa: "Chapa (card, bank, wallets)",
  cash: "Cash on delivery",
};

export interface Payment {
  id: number;
  orderId: number;
  provider: string;
  ref: string;
  amount: number;
  status: "pending" | "paid" | "failed" | "refunded";
  checkoutUrl: string | null;
  createdAt: string;
  paidAt: string | null;
}

function toPayment(r: Record<string, unknown>): Payment {
  return {
    id: r.id as number,
    orderId: r.order_id as number,
    provider: r.provider as string,
    ref: r.ref as string,
    amount: r.amount as number,
    status: r.status as Payment["status"],
    checkoutUrl: (r.checkout_url as string | null) ?? null,
    createdAt: r.created_at as string,
    paidAt: (r.paid_at as string | null) ?? null,
  };
}

export function getPayment(ref: string): Payment | null {
  const r = db().prepare("SELECT * FROM payments WHERE ref = ?").get(ref) as Record<string, unknown> | undefined;
  return r ? toPayment(r) : null;
}

export function isLiveProvider(method: PaymentMethod) {
  return method === "chapa" && !!process.env.CHAPA_SECRET_KEY;
}

function newRef(order: Order) {
  return `${order.code}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

/** Starts a checkout for an order and returns the URL to send the customer to. */
export async function startCheckout(order: Order): Promise<string> {
  if (order.paymentMethod === "cash") throw new Error("Cash orders don't need checkout.");
  if (order.paymentStatus === "paid") return `/track/${order.code}`;
  const ref = newRef(order);
  let checkoutUrl = `/pay/${ref}`;

  if (isLiveProvider(order.paymentMethod)) {
    const [first, ...rest] = order.senderName.split(" ");
    const res = await fetch("https://api.chapa.co/v1/transaction/initialize", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.CHAPA_SECRET_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: String(order.price),
        currency: "ETB",
        tx_ref: ref,
        first_name: first,
        last_name: rest.join(" ") || first,
        phone_number: "0" + order.senderPhone.slice(4),
        callback_url: appUrl(`/api/payments/chapa/callback`),
        return_url: appUrl(`/api/payments/chapa/return?tx_ref=${encodeURIComponent(ref)}`),
        customization: { title: "Tolo delivery", description: `Order ${order.code}` },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const json = (await res.json().catch(() => ({}))) as { status?: string; message?: unknown; data?: { checkout_url?: string } };
    if (!res.ok || json.status !== "success" || !json.data?.checkout_url) {
      throw new Error(`Chapa could not start the payment: ${typeof json.message === "string" ? json.message : res.status}`);
    }
    checkoutUrl = json.data.checkout_url;
  }

  db()
    .prepare("INSERT INTO payments (order_id, provider, ref, amount, status, checkout_url, created_at) VALUES (?, ?, ?, ?, 'pending', ?, ?)")
    .run(order.id, order.paymentMethod, ref, order.price, checkoutUrl, nowIso());
  return checkoutUrl;
}

function settle(p: Payment, raw: unknown) {
  if (p.status === "paid") return getOrder(p.orderId);
  db().prepare("UPDATE payments SET status='paid', paid_at=?, raw=? WHERE id=?").run(nowIso(), JSON.stringify(raw ?? null), p.id);
  return markOrderPaid(p.orderId, p.ref, p.provider);
}

/** Sandbox checkout approval. Refused for live providers. */
export function approveSandboxPayment(ref: string) {
  const p = getPayment(ref);
  if (!p) throw new Error("Payment not found.");
  if (isLiveProvider(p.provider as PaymentMethod)) throw new Error("Live payments are confirmed by the provider.");
  return settle(p, { sandbox: true });
}

export function failSandboxPayment(ref: string) {
  const p = getPayment(ref);
  if (!p || p.status !== "pending") return;
  db().prepare("UPDATE payments SET status='failed' WHERE id=?").run(p.id);
}

/** Verifies a Chapa transaction server-to-server before trusting any callback. */
export async function verifyChapa(ref: string) {
  const p = getPayment(ref);
  if (!p || !process.env.CHAPA_SECRET_KEY) return null;
  const res = await fetch(`https://api.chapa.co/v1/transaction/verify/${encodeURIComponent(ref)}`, {
    headers: { Authorization: `Bearer ${process.env.CHAPA_SECRET_KEY}` },
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as { status?: string; data?: { status?: string; amount?: number | string } };
  if (res.ok && json.data?.status === "success" && Number(json.data.amount) >= p.amount) return settle(p, json.data);
  return getOrder(p.orderId);
}

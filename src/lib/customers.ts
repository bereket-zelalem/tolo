import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { db, nowIso } from "./db";
import { normalizePhone } from "./format";
import { inServiceArea } from "./geo";
import { sendSms } from "./notify";
import { otp } from "./passwords";
import { toOrder, type Row } from "./orders";
import type { Order } from "./types";

const COOKIE = "tolo_customer";
const SESSION_DAYS = 60;
const CODE_TTL_MIN = 10;
const MAX_ATTEMPTS = 5;

export interface Customer {
  id: number;
  phone: string;
  name: string;
  createdAt: string;
}

export interface CustomerPlace {
  id: number;
  tag: string;
  label: string;
  context: string;
  details: string;
  lat: number;
  lng: number;
}

export class AccountError extends Error {}

const hashCode = (phone: string, code: string) => createHash("sha256").update(`${phone}:${code}`).digest("hex");

/** Texts a 4-digit sign-in code. Returns the code only when demo mode is on, so testers can sign in without SMS. */
export function requestCode(rawPhone: string): { phone: string; demoCode?: string } {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new AccountError("Enter an Ethiopian mobile number, e.g. 0911 23 45 67.");
  const recent = db()
    .prepare("SELECT created_at FROM customer_codes WHERE phone = ? AND created_at > ? ORDER BY created_at DESC")
    .all(phone, new Date(Date.now() - 3600_000).toISOString()) as { created_at: string }[];
  if (recent.length >= 5) throw new AccountError("Too many codes requested. Try again in an hour.");
  if (recent[0] && Date.now() - Date.parse(recent[0].created_at) < 30_000) throw new AccountError("Wait 30 seconds before asking for another code.");

  const code = otp();
  db()
    .prepare("INSERT INTO customer_codes (phone, code_hash, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .run(phone, hashCode(phone, code), nowIso(), new Date(Date.now() + CODE_TTL_MIN * 60_000).toISOString());
  sendSms(phone, `Tolo: your sign-in code is ${code}. It expires in ${CODE_TTL_MIN} minutes. Don't share it.`);
  return { phone, demoCode: demoMode() ? code : undefined };
}

export function demoMode() {
  return process.env.NODE_ENV !== "production" || process.env.TOLO_DEMO === "1";
}

/** Checks the code and opens a session. The mobile app keeps the token; the web wraps it in a cookie. */
export function verifyCodeForToken(rawPhone: string, code: string): { customer: Customer; token: string; expires: Date } {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new AccountError("That phone number isn't valid.");
  const row = db()
    .prepare("SELECT rowid, code_hash, attempts, expires_at FROM customer_codes WHERE phone = ? ORDER BY created_at DESC LIMIT 1")
    .get(phone) as { rowid: number; code_hash: string; attempts: number; expires_at: string } | undefined;
  if (!row || row.expires_at < nowIso()) throw new AccountError("That code has expired. Ask for a new one.");
  if (row.attempts >= MAX_ATTEMPTS) throw new AccountError("Too many wrong tries. Ask for a new code.");
  const ok = timingSafeEqual(Buffer.from(row.code_hash), Buffer.from(hashCode(phone, code.trim())));
  if (!ok) {
    db().prepare("UPDATE customer_codes SET attempts = attempts + 1 WHERE rowid = ?").run(row.rowid);
    throw new AccountError("That code isn't right.");
  }
  db().prepare("DELETE FROM customer_codes WHERE phone = ?").run(phone);

  db().prepare("INSERT INTO customers (phone, created_at) VALUES (?, ?) ON CONFLICT(phone) DO NOTHING").run(phone, nowIso());
  const customer = getCustomerByPhone(phone)!;
  // Pick up the name from their most recent booking if they never set one.
  if (!customer.name) {
    const last = db().prepare("SELECT sender_name FROM orders WHERE sender_phone = ? ORDER BY created_at DESC LIMIT 1").get(phone) as { sender_name: string } | undefined;
    if (last) {
      db().prepare("UPDATE customers SET name = ? WHERE id = ?").run(last.sender_name, customer.id);
      customer.name = last.sender_name;
    }
  }

  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 3600_000);
  db().prepare("INSERT INTO customer_sessions (token, customer_id, expires_at) VALUES (?, ?, ?)").run(token, customer.id, expires.toISOString());
  return { customer, token, expires };
}

/** Web sign-in: verifies the code and sets the session cookie. */
export async function verifyCode(rawPhone: string, code: string): Promise<Customer> {
  const { customer, token, expires } = verifyCodeForToken(rawPhone, code);
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires });
  return customer;
}

function getCustomerByPhone(phone: string): Customer | null {
  const r = db().prepare("SELECT id, phone, name, created_at FROM customers WHERE phone = ?").get(phone) as
    | { id: number; phone: string; name: string; created_at: string }
    | undefined;
  return r ? { id: r.id, phone: r.phone, name: r.name, createdAt: r.created_at } : null;
}

export const currentCustomer = cache(async (): Promise<Customer | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const r = db()
    .prepare(
      `SELECT c.id, c.phone, c.name, c.created_at FROM customer_sessions s JOIN customers c ON c.id = s.customer_id
       WHERE s.token = ? AND s.expires_at > ?`,
    )
    .get(token, nowIso()) as { id: number; phone: string; name: string; created_at: string } | undefined;
  return r ? { id: r.id, phone: r.phone, name: r.name, createdAt: r.created_at } : null;
});

/** Bearer-token lookup for the mobile app, which can't rely on cookies. */
export function customerForToken(token: string | null): Customer | null {
  if (!token) return null;
  const r = db()
    .prepare(`SELECT c.id, c.phone, c.name, c.created_at FROM customer_sessions s JOIN customers c ON c.id = s.customer_id WHERE s.token = ? AND s.expires_at > ?`)
    .get(token, nowIso()) as { id: number; phone: string; name: string; created_at: string } | undefined;
  return r ? { id: r.id, phone: r.phone, name: r.name, createdAt: r.created_at } : null;
}

export async function signOutCustomer() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) db().prepare("DELETE FROM customer_sessions WHERE token = ?").run(token);
  jar.delete(COOKIE);
}

export function updateCustomerName(id: number, name: string) {
  const clean = name.trim().slice(0, 80);
  if (clean.length < 2) throw new AccountError("Enter your name.");
  db().prepare("UPDATE customers SET name = ? WHERE id = ?").run(clean, id);
}

// ---- saved places ---------------------------------------------------------------

export function listPlaces(customerId: number): CustomerPlace[] {
  return db()
    .prepare("SELECT id, tag, label, context, details, lat, lng FROM customer_places WHERE customer_id = ? ORDER BY CASE tag WHEN 'home' THEN 0 WHEN 'work' THEN 1 ELSE 2 END, created_at")
    .all(customerId)
    // node:sqlite rows have a null prototype; React only passes plain objects to client components.
    .map((r) => ({ ...r }) as unknown as CustomerPlace);
}

export function savePlace(customerId: number, p: Omit<CustomerPlace, "id"> & { id?: number }) {
  const tag = p.tag.trim().toLowerCase().slice(0, 30);
  if (!tag) throw new AccountError("Give the place a name, like Home or Shop.");
  if (!inServiceArea(p.lat, p.lng)) throw new AccountError("Saved places must be inside Addis Ababa.");
  const count = (db().prepare("SELECT COUNT(*) AS n FROM customer_places WHERE customer_id = ?").get(customerId) as { n: number }).n;
  if (p.id) {
    db()
      .prepare("UPDATE customer_places SET tag = ?, label = ?, context = ?, details = ?, lat = ?, lng = ? WHERE id = ? AND customer_id = ?")
      .run(tag, p.label, p.context, p.details, p.lat, p.lng, p.id, customerId);
    return;
  }
  if (count >= 12) throw new AccountError("You can save up to 12 places.");
  // Home and work are unique; saving again replaces them.
  if (tag === "home" || tag === "work") db().prepare("DELETE FROM customer_places WHERE customer_id = ? AND tag = ?").run(customerId, tag);
  db()
    .prepare("INSERT INTO customer_places (customer_id, tag, label, context, details, lat, lng, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(customerId, tag, p.label.slice(0, 120), p.context.slice(0, 120), p.details.slice(0, 200), p.lat, p.lng, nowIso());
}

export function deletePlace(customerId: number, id: number) {
  db().prepare("DELETE FROM customer_places WHERE id = ? AND customer_id = ?").run(id, customerId);
}

// ---- orders ---------------------------------------------------------------------

/** Everything this phone number sent or is receiving, newest first. */
export function customerOrders(phone: string, limit = 100): Array<Order & { direction: "sent" | "incoming" }> {
  const rows = db()
    .prepare("SELECT * FROM orders WHERE sender_phone = ? OR recipient_phone = ? ORDER BY created_at DESC LIMIT ?")
    .all(phone, phone, limit) as Row[];
  return rows.map((r) => {
    const o = toOrder(r);
    return { ...o, direction: o.senderPhone === phone ? ("sent" as const) : ("incoming" as const) };
  });
}

export function customerStats(phone: string) {
  const r = db()
    .prepare(
      `SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN status = 'delivered' THEN price END), 0) AS spent,
              SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) AS delivered
       FROM orders WHERE sender_phone = ?`,
    )
    .get(phone) as { n: number; spent: number; delivered: number };
  return { orders: r.n, delivered: r.delivered ?? 0, spent: r.spent };
}

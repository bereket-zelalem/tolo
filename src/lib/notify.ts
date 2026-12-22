import "server-only";
import { db, nowIso } from "./db";

/**
 * SMS notifications. With AFROMESSAGE_TOKEN set, messages go out through
 * AfroMessage (a widely used Ethiopian SMS gateway). Without it, messages are
 * kept in the outbox and shown in the ops console, which is what you want in
 * development.
 */

export interface SmsMessage {
  id: number;
  orderId: number | null;
  orderCode: string | null;
  toPhone: string;
  body: string;
  provider: string;
  status: string;
  error: string | null;
  createdAt: string;
}

function provider() {
  return process.env.AFROMESSAGE_TOKEN ? "afromessage" : "outbox";
}

async function deliverAfroMessage(to: string, body: string) {
  const url = new URL("https://api.afromessage.com/api/send");
  url.searchParams.set("to", to);
  url.searchParams.set("message", body);
  if (process.env.AFROMESSAGE_SENDER_ID) url.searchParams.set("from", process.env.AFROMESSAGE_SENDER_ID);
  if (process.env.AFROMESSAGE_SENDER_NAME) url.searchParams.set("sender", process.env.AFROMESSAGE_SENDER_NAME);
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${process.env.AFROMESSAGE_TOKEN}` },
    signal: AbortSignal.timeout(8000),
  });
  const json = (await res.json().catch(() => ({}))) as { acknowledge?: string; response?: { errors?: string[] } };
  if (!res.ok || json.acknowledge !== "success") {
    throw new Error(json.response?.errors?.join(", ") || `HTTP ${res.status}`);
  }
}

/** Records the message and sends it in the background. Never throws. */
export function sendSms(to: string, body: string, orderId: number | null = null) {
  const p = provider();
  const res = db()
    .prepare("INSERT INTO messages (order_id, to_phone, body, provider, status, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(orderId, to, body, p, p === "outbox" ? "logged" : "sending", nowIso());
  if (p === "outbox") return;
  const id = res.lastInsertRowid;
  deliverAfroMessage(to, body)
    .then(() => db().prepare("UPDATE messages SET status = 'sent' WHERE id = ?").run(id))
    .catch((err: Error) => db().prepare("UPDATE messages SET status = 'failed', error = ? WHERE id = ?").run(err.message, id));
}

export function listMessages(limit = 200, orderId?: number): SmsMessage[] {
  const rows = db()
    .prepare(
      `SELECT m.*, o.code AS order_code FROM messages m LEFT JOIN orders o ON o.id = m.order_id
       ${orderId ? "WHERE m.order_id = ?" : ""} ORDER BY m.id DESC LIMIT ?`,
    )
    .all(...(orderId ? [orderId, limit] : [limit])) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: r.id as number,
    orderId: (r.order_id as number | null) ?? null,
    orderCode: (r.order_code as string | null) ?? null,
    toPhone: r.to_phone as string,
    body: r.body as string,
    provider: r.provider as string,
    status: r.status as string,
    error: (r.error as string | null) ?? null,
    createdAt: r.created_at as string,
  }));
}

export function appUrl(path = "") {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "") + path;
}

import { autoAssign, autoDispatchEnabled } from "@/lib/dispatch";
import { verifyChapa } from "@/lib/payments";

/**
 * Chapa calls this after a payment (GET with query params, or POST webhook).
 * We never trust the payload: the transaction is verified server-to-server.
 */
async function handle(ref: string | null) {
  if (!ref) return Response.json({ error: "missing tx_ref" }, { status: 400 });
  const order = await verifyChapa(ref);
  if (order?.status === "placed" && autoDispatchEnabled()) autoAssign(order.id);
  return Response.json({ ok: true });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  return handle(url.searchParams.get("trx_ref") ?? url.searchParams.get("tx_ref"));
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { tx_ref?: string; trx_ref?: string };
  return handle(body.tx_ref ?? body.trx_ref ?? null);
}

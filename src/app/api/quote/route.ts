import { listVehicleClasses } from "@/lib/fleet";
import { OrderError, priceOrder } from "@/lib/orders";
import { classCanCarry } from "@/lib/pricing";
import { quoteSchema } from "@/lib/validation";

export interface VehicleQuote {
  id: string;
  ok: boolean;
  reason?: "size" | "distance" | "other";
  error?: string;
  total?: number;
  lines?: { label: string; amount: number }[];
  etaMinutes?: number;
  distanceKm?: number;
  peak?: boolean;
}

/** Prices a trip for every active vehicle class so the customer can compare. */
export async function POST(req: Request) {
  const parsed = quoteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request" }, { status: 400 });
  const input = parsed.data;

  const quotes: VehicleQuote[] = listVehicleClasses({ activeOnly: true }).map((vc) => {
    if (!classCanCarry(vc.id, input.packageSize)) return { id: vc.id, ok: false, reason: "size" };
    try {
      const q = priceOrder({ ...input, vehicleClass: vc.id });
      return { id: vc.id, ok: true, total: q.total, lines: q.lines, etaMinutes: q.etaMinutes, distanceKm: q.distanceKm, peak: q.peak };
    } catch (err) {
      const message = err instanceof OrderError ? err.message : "Unavailable";
      return { id: vc.id, ok: false, reason: message.includes("limited to") ? "distance" : "other", error: message };
    }
  });

  return Response.json({ quotes });
}

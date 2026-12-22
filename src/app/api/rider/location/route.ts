import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { getDriverByUser, updateDriverLocation } from "@/lib/fleet";
import { inServiceArea } from "@/lib/geo";

const body = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });

/** GPS pings from the rider app. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user || user.role !== "rider") return Response.json({ error: "unauthorized" }, { status: 401 });
  const driver = getDriverByUser(user.id);
  if (!driver || driver.status === "offline") return Response.json({ ok: false, reason: "offline" });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400 });
  const { lat, lng } = parsed.data;
  // Ignore pings from outside the city (e.g. a phone on a test location) instead of drawing riders in the ocean.
  if (!inServiceArea(lat, lng)) return Response.json({ ok: false, reason: "outside_service_area" });
  updateDriverLocation(driver.id, lat, lng);
  return Response.json({ ok: true });
}

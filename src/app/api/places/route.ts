import { NextResponse, type NextRequest } from "next/server";
import { inServiceArea } from "@/lib/geo";
import { reverseGeocode, searchPlaces } from "@/lib/places";

/** GET /api/places?q=edna  → suggestions.   GET /api/places?lat=..&lng=..  → label for a point. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const lat = Number(sp.get("lat"));
  const lng = Number(sp.get("lng"));
  const hasPoint = sp.has("lat") && sp.has("lng") && Number.isFinite(lat) && Number.isFinite(lng);
  const q = sp.get("q");
  if (q != null) {
    const places = await searchPlaces(q.slice(0, 80), hasPoint && inServiceArea(lat, lng) ? { lat, lng } : undefined);
    return NextResponse.json({ places });
  }
  if (!hasPoint) return NextResponse.json({ error: "Pass q, or lat and lng." }, { status: 400 });
  if (!inServiceArea(lat, lng)) return NextResponse.json({ error: "outside", name: "Outside Addis Ababa", context: "" }, { status: 422 });
  return NextResponse.json(await reverseGeocode(lat, lng));
}

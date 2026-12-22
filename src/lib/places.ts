import "server-only";
import { AREAS, inServiceArea, nearestArea, SERVICE_BOUNDS } from "./geo";

export interface Place {
  id: string;
  name: string;
  /** Second line: neighbourhood / sub-city. */
  context: string;
  lat: number;
  lng: number;
  source: "area" | "osm";
}

// Photon (komoot) is an open geocoder over OpenStreetMap that allows search-as-you-type.
// Point PLACES_API_URL at your own Photon instance for production traffic.
const API = process.env.PLACES_API_URL ?? "https://photon.komoot.io";
const BBOX = `${SERVICE_BOUNDS.minLng},${SERVICE_BOUNDS.minLat},${SERVICE_BOUNDS.maxLng},${SERVICE_BOUNDS.maxLat}`;
const UA = "Tolo/1.0 (+https://github.com/bereket-zelalem/tolo)";

const cache = new Map<string, { at: number; value: unknown }>();
async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  const value = await load();
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 2000) cache.delete(cache.keys().next().value!);
  return value;
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: { osm_id: number; osm_type: string; name?: string; street?: string; housenumber?: string; district?: string; county?: string; city?: string };
}

function fromPhoton(f: PhotonFeature): Place | null {
  const [lng, lat] = f.geometry.coordinates;
  if (!inServiceArea(lat, lng)) return null;
  const p = f.properties;
  const name = p.name ?? (p.street ? `${p.street}${p.housenumber ? " " + p.housenumber : ""}` : null);
  if (!name) return null;
  const area = nearestArea(lat, lng).en;
  const context = [p.street && p.street !== name ? p.street : null, p.county ?? area].filter(Boolean).join(", ");
  return { id: `${p.osm_type}${p.osm_id}`, name, context: context || area, lat, lng, source: "osm" };
}

function matchAreas(q: string): Place[] {
  const needle = q.trim().toLowerCase();
  return AREAS.filter((a) => a.en.toLowerCase().includes(needle) || a.am.includes(q.trim()))
    .slice(0, 4)
    .map((a) => ({ id: `area:${a.id}`, name: a.en, context: `${a.am} · Addis Ababa`, lat: a.lat, lng: a.lng, source: "area" as const }));
}

/** Search places inside the Addis service area: known neighbourhoods first, then OpenStreetMap. */
export async function searchPlaces(q: string, near?: { lat: number; lng: number }): Promise<Place[]> {
  const query = q.trim();
  if (query.length < 2) return [];
  const local = matchAreas(query);
  let remote: Place[] = [];
  try {
    remote = await cached(`s:${query.toLowerCase()}:${near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : ""}`, 10 * 60_000, async () => {
      const url = new URL("/api/", API);
      url.searchParams.set("q", query);
      url.searchParams.set("bbox", BBOX);
      url.searchParams.set("limit", "8");
      if (near) {
        url.searchParams.set("lat", String(near.lat));
        url.searchParams.set("lon", String(near.lng));
      }
      const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(4000) });
      if (!res.ok) return [];
      const json = (await res.json()) as { features: PhotonFeature[] };
      return json.features.map(fromPhoton).filter((p): p is Place => !!p);
    });
  } catch {
    // Geocoder unreachable: neighbourhood matches still work offline.
  }
  const seen = new Set<string>();
  return [...local, ...remote].filter((p) => {
    const k = `${p.name.toLowerCase()}|${p.lat.toFixed(3)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 8);
}

/** Best human label for a point, e.g. "Africa Park, Kazanchis". Falls back to the nearest neighbourhood. */
export async function reverseGeocode(lat: number, lng: number): Promise<{ name: string; context: string }> {
  const area = nearestArea(lat, lng);
  const fallback = { name: `Near ${area.en}`, context: "Addis Ababa" };
  try {
    return await cached(`r:${lat.toFixed(4)},${lng.toFixed(4)}`, 60 * 60_000, async () => {
      const url = new URL("/reverse", API);
      url.searchParams.set("lat", String(lat));
      url.searchParams.set("lon", String(lng));
      url.searchParams.set("radius", "0.25");
      const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(4000) });
      if (!res.ok) return fallback;
      const json = (await res.json()) as { features: PhotonFeature[] };
      const p = json.features[0] ? fromPhoton(json.features[0]) : null;
      return p ? { name: p.name, context: `${area.en}, Addis Ababa` } : fallback;
    });
  } catch {
    return fallback;
  }
}

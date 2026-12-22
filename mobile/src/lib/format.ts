export function birr(n: number) {
  return `ETB ${Math.round(n).toLocaleString("en-US")}`;
}

export function minutes(m: number) {
  if (m < 60) return `${Math.round(m)} min`;
  const h = Math.floor(m / 60);
  const r = Math.round(m % 60);
  return r ? `${h} h ${r} min` : `${h} h`;
}

export function km(n: number) {
  return `${n.toFixed(1)} km`;
}

export function displayPhone(e164: string) {
  const local = e164.startsWith("+251") ? "0" + e164.slice(4) : e164;
  return local.replace(/^(\d{4})(\d{2})(\d{2})(\d{2})$/, "$1 $2 $3 $4");
}

const tz = "Africa/Addis_Ababa";
export function dateTime(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}
export function time(iso: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

/** Rough service area for Addis Ababa; matches the server. */
export const SERVICE_BOUNDS = { minLat: 8.82, maxLat: 9.12, minLng: 38.63, maxLng: 38.95 };
export const ADDIS_CENTER = { lat: 9.0108, lng: 38.7613 };
export function inServiceArea(lat: number, lng: number) {
  return lat >= SERVICE_BOUNDS.minLat && lat <= SERVICE_BOUNDS.maxLat && lng >= SERVICE_BOUNDS.minLng && lng <= SERVICE_BOUNDS.maxLng;
}

export const STATUS_LABEL: Record<string, string> = {
  pending_payment: "Awaiting payment",
  placed: "Finding a rider",
  assigned: "Rider assigned",
  en_route_pickup: "Rider on the way",
  picked_up: "On the way to drop-off",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const VEHICLE_LABEL: Record<string, string> = { bicycle: "Bicycle", motorbike: "Motorbike", car: "Car / Van", truck: "Moving truck" };

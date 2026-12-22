/**
 * Normalises Ethiopian mobile numbers (Ethio Telecom 09…, Safaricom 07…) to
 * E.164. Returns null when the input is not a valid mobile number.
 */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, "");
  let local: string | null = null;
  if (/^\+251[79]\d{8}$/.test(digits)) local = digits.slice(4);
  else if (/^251[79]\d{8}$/.test(digits)) local = digits.slice(3);
  else if (/^0[79]\d{8}$/.test(digits)) local = digits.slice(1);
  else if (/^[79]\d{8}$/.test(digits)) local = digits;
  return local ? `+251${local}` : null;
}

/** +251911234567 -> 0911 23 45 67 */
export function displayPhone(e164: string) {
  const local = e164.startsWith("+251") ? "0" + e164.slice(4) : e164;
  return local.replace(/^(\d{4})(\d{2})(\d{2})(\d{2})$/, "$1 $2 $3 $4");
}

export function formatBirr(amount: number) {
  return `ETB ${Math.round(amount).toLocaleString("en-US")}`;
}

export function formatKm(km: number) {
  return `${km.toFixed(1)} km`;
}

export function formatMinutes(min: number) {
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}

const TZ = "Africa/Addis_Ababa";

export function formatDateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatTime(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso),
  );
}

/** Current time; a function so render code reads the clock in one place. */
export function nowMs() {
  return Date.now();
}

export function timeAgo(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return "never";
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

export function minutesBetween(a: string | null, b: string | null) {
  if (!a || !b) return null;
  return (new Date(b).getTime() - new Date(a).getTime()) / 60000;
}

/** Hour of day in Addis Ababa (UTC+3, no DST). */
export function addisHour(date = new Date()) {
  return (date.getUTCHours() + 3) % 24;
}

/** Start of "today" in Addis Ababa, as an ISO string in UTC. */
export function addisStartOfDay(date = new Date()) {
  const shifted = new Date(date.getTime() + 3 * 3600_000);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - 3 * 3600_000).toISOString();
}

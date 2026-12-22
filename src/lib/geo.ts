export interface Area {
  id: string;
  en: string;
  am: string;
  lat: number;
  lng: number;
}

/**
 * Neighbourhood anchors for Addis Ababa. Customers start from an area and then
 * fine-tune the pin, because most addresses here are landmark based rather than
 * street-number based.
 */
export const AREAS: Area[] = [
  { id: "bole", en: "Bole (Edna Mall)", am: "ቦሌ (ኤድና ሞል)", lat: 8.9967, lng: 38.7889 },
  { id: "bole-airport", en: "Bole Airport", am: "ቦሌ ኤርፖርት", lat: 8.9806, lng: 38.7963 },
  { id: "atlas", en: "Atlas", am: "አትላስ", lat: 9.0012, lng: 38.7802 },
  { id: "wello-sefer", en: "Wello Sefer", am: "ወሎ ሰፈር", lat: 9.0002, lng: 38.7701 },
  { id: "22", en: "22 Mazoria", am: "ሃያ ሁለት", lat: 9.0071, lng: 38.7862 },
  { id: "kazanchis", en: "Kazanchis", am: "ካዛንቺስ", lat: 9.0153, lng: 38.7633 },
  { id: "mexico", en: "Mexico", am: "ሜክሲኮ", lat: 9.0103, lng: 38.7451 },
  { id: "piassa", en: "Piassa", am: "ፒያሳ", lat: 9.0349, lng: 38.7522 },
  { id: "merkato", en: "Merkato", am: "መርካቶ", lat: 9.0302, lng: 38.7371 },
  { id: "arat-kilo", en: "Arat Kilo", am: "አራት ኪሎ", lat: 9.0331, lng: 38.7629 },
  { id: "sidist-kilo", en: "Sidist Kilo", am: "ስድስት ኪሎ", lat: 9.0421, lng: 38.7612 },
  { id: "shiro-meda", en: "Shiro Meda", am: "ሽሮ ሜዳ", lat: 9.0652, lng: 38.7648 },
  { id: "gullele", en: "Gullele", am: "ጉለሌ", lat: 9.0601, lng: 38.7402 },
  { id: "lideta", en: "Lideta", am: "ልደታ", lat: 9.0102, lng: 38.7352 },
  { id: "tor-hailoch", en: "Tor Hailoch", am: "ጦር ኃይሎች", lat: 9.0161, lng: 38.7203 },
  { id: "kolfe", en: "Kolfe", am: "ኮልፌ", lat: 9.0251, lng: 38.7052 },
  { id: "sarbet", en: "Sarbet", am: "ሳርቤት", lat: 8.9972, lng: 38.7348 },
  { id: "old-airport", en: "Old Airport", am: "ኦልድ ኤርፖርት", lat: 8.9931, lng: 38.7469 },
  { id: "bisrate-gabriel", en: "Bisrate Gabriel", am: "ብስራተ ገብርኤል", lat: 8.9801, lng: 38.7302 },
  { id: "jemo", en: "Jemo", am: "ጀሞ", lat: 8.9622, lng: 38.7101 },
  { id: "lebu", en: "Lebu", am: "ለቡ", lat: 8.9531, lng: 38.7252 },
  { id: "gofa", en: "Gofa", am: "ጎፋ", lat: 8.9851, lng: 38.7553 },
  { id: "gotera", en: "Gotera", am: "ጎተራ", lat: 8.9902, lng: 38.7551 },
  { id: "saris", en: "Saris", am: "ሳሪስ", lat: 8.9532, lng: 38.7571 },
  { id: "kality", en: "Kality", am: "ቃሊቲ", lat: 8.9001, lng: 38.7681 },
  { id: "megenagna", en: "Megenagna", am: "መገናኛ", lat: 9.0201, lng: 38.8019 },
  { id: "lamberet", en: "Lamberet", am: "ላምበረት", lat: 9.0302, lng: 38.8151 },
  { id: "gerji", en: "Gerji", am: "ገርጂ", lat: 8.9982, lng: 38.8141 },
  { id: "summit", en: "Summit", am: "ሰሚት", lat: 8.9931, lng: 38.8531 },
  { id: "cmc", en: "CMC", am: "ሲኤምሲ", lat: 9.0215, lng: 38.8471 },
  { id: "kotebe", en: "Kotebe", am: "ኮተቤ", lat: 9.0392, lng: 38.8372 },
  { id: "ayat", en: "Ayat", am: "አያት", lat: 9.0301, lng: 38.8831 },
];

export const ADDIS_CENTER: [number, number] = [9.0108, 38.7613];

/** Rough service boundary for Addis Ababa and its immediate surroundings. */
export const SERVICE_BOUNDS = { minLat: 8.82, maxLat: 9.12, minLng: 38.63, maxLng: 38.95 };

export function inServiceArea(lat: number, lng: number) {
  return (
    lat >= SERVICE_BOUNDS.minLat &&
    lat <= SERVICE_BOUNDS.maxLat &&
    lng >= SERVICE_BOUNDS.minLng &&
    lng <= SERVICE_BOUNDS.maxLng
  );
}

const EARTH_RADIUS_KM = 6371;

export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

/**
 * Straight-line distance understates real road distance. 1.35 is a reasonable
 * multiplier for Addis' radial road network until a routing API is wired in.
 */
export const ROAD_FACTOR = 1.35;

export function roadDistanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  return Math.round(haversineKm(aLat, aLng, bLat, bLng) * ROAD_FACTOR * 10) / 10;
}

export function nearestArea(lat: number, lng: number): Area {
  let best = AREAS[0];
  let bestD = Infinity;
  for (const a of AREAS) {
    const d = haversineKm(lat, lng, a.lat, a.lng);
    if (d < bestD) {
      bestD = d;
      best = a;
    }
  }
  return best;
}

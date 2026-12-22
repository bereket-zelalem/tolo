import { addisHour } from "./format";
import type { PackageSize, PriceLine, VehicleClass, VehicleClassConfig } from "./types";

export const DEFAULT_VEHICLE_CLASSES: VehicleClassConfig[] = [
  {
    id: "bicycle",
    name: "Bicycle",
    description: "Documents, keys and small parcels across nearby neighbourhoods.",
    maxWeightKg: 5,
    maxDistanceKm: 8,
    baseFare: 60,
    perKm: 15,
    minFare: 80,
    helperFee: 0,
    perFloorFee: 0,
    speedKmh: 13,
    active: true,
  },
  {
    id: "motorbike",
    name: "Motorbike",
    description: "Fast city-wide delivery for parcels up to a backpack box.",
    maxWeightKg: 20,
    maxDistanceKm: 40,
    baseFare: 100,
    perKm: 22,
    minFare: 150,
    helperFee: 0,
    perFloorFee: 0,
    speedKmh: 24,
    active: true,
  },
  {
    id: "car",
    name: "Car / Van",
    description: "Bulky boxes, electronics, stock for shops and multiple parcels.",
    maxWeightKg: 300,
    maxDistanceKm: 60,
    baseFare: 250,
    perKm: 40,
    minFare: 350,
    helperFee: 400,
    perFloorFee: 50,
    speedKmh: 20,
    active: true,
  },
  {
    id: "truck",
    name: "Moving truck",
    description: "Home and office moves, furniture and appliances. Isuzu-class truck with crew.",
    maxWeightKg: 3500,
    maxDistanceKm: 80,
    baseFare: 2500,
    perKm: 90,
    minFare: 3000,
    helperFee: 600,
    perFloorFee: 150,
    speedKmh: 16,
    active: true,
  },
];

export const PACKAGE_SIZE_INFO: Record<PackageSize, { label: string; hint: string; typicalKg: number }> = {
  envelope: { label: "Envelope", hint: "Documents, cards, keys", typicalKg: 0.5 },
  small: { label: "Small box", hint: "Fits in a backpack", typicalKg: 3 },
  medium: { label: "Medium box", hint: "Up to a carry-on suitcase", typicalKg: 12 },
  large: { label: "Large item", hint: "TV, mattress, several boxes", typicalKg: 60 },
  household: { label: "Household move", hint: "Rooms of furniture and appliances", typicalKg: 1500 },
};

/** Smallest vehicle that is allowed to carry each package size. */
export const MIN_CLASS_FOR_SIZE: Record<PackageSize, VehicleClass> = {
  envelope: "bicycle",
  small: "bicycle",
  medium: "motorbike",
  large: "car",
  household: "truck",
};

const CLASS_RANK: Record<VehicleClass, number> = { bicycle: 0, motorbike: 1, car: 2, truck: 3 };

export function classCanCarry(vehicle: VehicleClass, size: PackageSize) {
  return CLASS_RANK[vehicle] >= CLASS_RANK[MIN_CLASS_FOR_SIZE[size]];
}

export const PEAK_MULTIPLIER = 1.15;

/** Morning and evening traffic peaks in Addis. */
export function isPeakHour(date = new Date()) {
  const h = addisHour(date);
  return (h >= 7 && h < 9) || (h >= 17 && h < 19);
}

export interface QuoteInput {
  vehicle: VehicleClassConfig;
  distanceKm: number;
  helpers: number;
  floorsPickup: number;
  floorsDropoff: number;
  at?: Date;
}

export interface Quote {
  total: number;
  lines: PriceLine[];
  etaMinutes: number;
  peak: boolean;
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

export function quote({ vehicle, distanceKm, helpers, floorsPickup, floorsDropoff, at }: QuoteInput): Quote {
  const lines: PriceLine[] = [];
  lines.push({ label: "Base fare", amount: vehicle.baseFare });
  lines.push({ label: `Distance (${distanceKm.toFixed(1)} km)`, amount: roundTo(distanceKm * vehicle.perKm, 5) });

  if (helpers > 0 && vehicle.helperFee > 0) {
    lines.push({ label: `Loading crew (${helpers})`, amount: helpers * vehicle.helperFee });
  }
  const floors = floorsPickup + floorsDropoff;
  if (floors > 0 && vehicle.perFloorFee > 0) {
    const crew = Math.max(1, helpers);
    lines.push({ label: `Stairs (${floors} floor${floors > 1 ? "s" : ""})`, amount: floors * vehicle.perFloorFee * crew });
  }

  let subtotal = lines.reduce((s, l) => s + l.amount, 0);
  if (subtotal < vehicle.minFare) {
    lines.push({ label: "Minimum fare adjustment", amount: vehicle.minFare - subtotal });
    subtotal = vehicle.minFare;
  }

  const peak = isPeakHour(at);
  if (peak) {
    const surcharge = roundTo(subtotal * (PEAK_MULTIPLIER - 1), 5);
    lines.push({ label: "Peak-hour traffic", amount: surcharge });
    subtotal += surcharge;
  }

  const speed = peak ? vehicle.speedKmh * 0.8 : vehicle.speedKmh;
  // pickup buffer + drive time + loading time for crew jobs
  const loading = vehicle.id === "truck" ? 60 + floors * 10 : vehicle.id === "car" ? 10 : 5;
  const etaMinutes = Math.round(10 + (distanceKm / speed) * 60 + loading);

  return { total: roundTo(subtotal, 5), lines, etaMinutes, peak };
}

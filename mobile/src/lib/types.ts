export type VehicleClass = "bicycle" | "motorbike" | "car" | "truck";
export type PackageSize = "envelope" | "small" | "medium" | "large" | "household";
export type PaymentMethod = "telebirr" | "cbe_birr" | "chapa" | "cash";
export type OrderStatus = "pending_payment" | "placed" | "assigned" | "en_route_pickup" | "picked_up" | "delivered" | "cancelled";

export interface Place {
  label: string;
  lat: number;
  lng: number;
  details: string;
}

export interface VehicleClassConfig {
  id: VehicleClass;
  name: string;
  description: string;
  maxWeightKg: number;
  maxDistanceKm: number;
  minFare: number;
  helperFee: number;
}

export interface VehicleQuote {
  id: VehicleClass;
  ok: boolean;
  reason?: "size" | "distance";
  error?: string;
  total?: number;
  distanceKm?: number;
  etaMinutes?: number;
  lines?: { label: string; amount: number }[];
  peak?: boolean;
}

export interface Customer {
  id: number;
  phone: string;
  name: string;
}

export interface SavedPlace {
  id: number;
  tag: string;
  label: string;
  context: string;
  details: string;
  lat: number;
  lng: number;
}

export interface CustomerOrder {
  code: string;
  status: OrderStatus;
  vehicleClass: VehicleClass;
  packageSize: PackageSize;
  itemDescription: string;
  pickup: Place;
  dropoff: Place;
  senderName: string;
  recipientName: string;
  recipientPhone: string;
  distanceKm: number;
  etaMinutes: number;
  price: number;
  priceBreakdown: { label: string; amount: number }[];
  paymentMethod: PaymentMethod;
  paymentStatus: string;
  deliveryCode: string | null;
  scheduledFor: string | null;
  createdAt: string;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  rating: number | null;
  direction?: "sent" | "incoming";
  driver: { name: string; phone: string; plate: string; vehicleModel: string; lat: number | null; lng: number | null; locationAt: string | null } | null;
}

export interface Driver {
  id: number;
  name: string;
  phone: string;
  vehicleClass: VehicleClass;
  plate: string;
  vehicleModel: string;
  status: "offline" | "available" | "busy";
  lat: number | null;
  lng: number | null;
}

export interface RiderJob {
  id: number;
  code: string;
  status: OrderStatus;
  vehicleClass: VehicleClass;
  packageSize: PackageSize;
  itemDescription: string;
  weightKg: number;
  fragile: boolean;
  helpers: number;
  floorsPickup: number;
  floorsDropoff: number;
  pickup: Place;
  dropoff: Place;
  senderName: string;
  senderPhone: string;
  recipientName: string;
  recipientPhone: string;
  notes: string;
  distanceKm: number;
  price: number;
  collectCash: boolean;
  scheduledFor: string | null;
  createdAt: string;
  deliveredAt: string | null;
}

export interface Suggestion {
  id: string;
  name: string;
  context: string;
  lat: number;
  lng: number;
}

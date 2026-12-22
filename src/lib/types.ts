export const VEHICLE_CLASSES = ["bicycle", "motorbike", "car", "truck"] as const;
export type VehicleClass = (typeof VEHICLE_CLASSES)[number];

export const ORDER_STATUSES = [
  "pending_payment",
  "placed",
  "assigned",
  "en_route_pickup",
  "picked_up",
  "delivered",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Statuses where the order still needs attention from ops or a rider. */
export const ACTIVE_STATUSES: OrderStatus[] = ["placed", "assigned", "en_route_pickup", "picked_up"];

export const PAYMENT_METHODS = ["telebirr", "cbe_birr", "chapa", "cash"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type PaymentStatus = "unpaid" | "paid" | "refunded";

export const PACKAGE_SIZES = ["envelope", "small", "medium", "large", "household"] as const;
export type PackageSize = (typeof PACKAGE_SIZES)[number];

export type Role = "admin" | "dispatcher" | "rider";

export type DriverStatus = "offline" | "available" | "busy";

export interface VehicleClassConfig {
  id: VehicleClass;
  name: string;
  description: string;
  maxWeightKg: number;
  maxDistanceKm: number;
  baseFare: number;
  perKm: number;
  minFare: number;
  helperFee: number;
  perFloorFee: number;
  speedKmh: number;
  active: boolean;
}

export interface Place {
  label: string;
  lat: number;
  lng: number;
  /** Landmark-style directions, the way addresses actually work in Addis. */
  details: string;
}

export interface Order {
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
  etaMinutes: number;
  price: number;
  priceBreakdown: PriceLine[];
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentRef: string | null;
  deliveryOtp: string;
  scheduledFor: string | null;
  driverId: number | null;
  createdAt: string;
  assignedAt: string | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  rating: number | null;
}

export interface PriceLine {
  label: string;
  amount: number;
}

export interface Driver {
  id: number;
  userId: number | null;
  name: string;
  phone: string;
  vehicleClass: VehicleClass;
  plate: string;
  vehicleModel: string;
  status: DriverStatus;
  lat: number | null;
  lng: number | null;
  locationAt: string | null;
  active: boolean;
  createdAt: string;
}

export interface OrderEvent {
  id: number;
  orderId: number;
  type: string;
  message: string;
  actor: string;
  createdAt: string;
}

export interface User {
  id: number;
  name: string;
  login: string;
  role: Role;
}

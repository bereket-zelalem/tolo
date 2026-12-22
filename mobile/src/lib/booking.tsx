import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { PackageSize, PaymentMethod, VehicleClass } from "./types";

export interface Spot {
  label: string;
  context: string;
  lat: number;
  lng: number;
  details: string;
}

export interface Booking {
  pickup: Spot | null;
  dropoff: Spot | null;
  packageSize: PackageSize;
  itemDescription: string;
  fragile: boolean;
  vehicle: VehicleClass | null;
  helpers: number;
  floorsPickup: number;
  floorsDropoff: number;
  recipientName: string;
  recipientPhone: string;
  notes: string;
  payment: PaymentMethod;
}

const initial: Booking = {
  pickup: null,
  dropoff: null,
  packageSize: "small",
  itemDescription: "",
  fragile: false,
  vehicle: null,
  helpers: 0,
  floorsPickup: 0,
  floorsDropoff: 0,
  recipientName: "",
  recipientPhone: "",
  notes: "",
  payment: "telebirr",
};

const Ctx = createContext<{ b: Booking; set: (patch: Partial<Booking>) => void; reset: () => void } | null>(null);

export function BookingProvider({ children }: { children: ReactNode }) {
  const [b, setB] = useState<Booking>(initial);
  const value = useMemo(
    () => ({
      b,
      set: (patch: Partial<Booking>) => setB((cur) => ({ ...cur, ...patch })),
      reset: () => setB((cur) => ({ ...initial, pickup: cur.pickup ? { ...cur.pickup, details: "" } : null })),
    }),
    [b],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useBooking() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useBooking outside provider");
  return v;
}

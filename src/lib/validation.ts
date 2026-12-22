import { z } from "zod";
import { normalizePhone } from "./format";
import { PACKAGE_SIZES, PAYMENT_METHODS, VEHICLE_CLASSES } from "./types";

const coord = z.object({ lat: z.number(), lng: z.number() });

export const placeSchema = coord.extend({
  label: z.string().trim().min(1, "Choose an area").max(80),
  // Optional: the pin is usually enough, and the rider can call.
  details: z.string().trim().max(200).default(""),
});

export const phoneSchema = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const p = normalizePhone(v);
    if (!p) {
      ctx.addIssue({ code: "custom", message: "Enter a valid Ethiopian mobile number" });
      return z.NEVER;
    }
    return p;
  });

const int = (max: number) => z.coerce.number().int().min(0).max(max);

export const quoteSchema = z.object({
  pickup: coord,
  dropoff: coord,
  packageSize: z.enum(PACKAGE_SIZES),
  helpers: int(6).default(0),
  floorsPickup: int(20).default(0),
  floorsDropoff: int(20).default(0),
});

const SIZE_NAME: Record<(typeof PACKAGE_SIZES)[number], string> = {
  envelope: "Documents",
  small: "Small parcel",
  medium: "Medium parcel",
  large: "Large item",
  household: "Household move",
};

export const orderSchema = quoteSchema.extend({
  pickup: placeSchema,
  dropoff: placeSchema,
  vehicleClass: z.enum(VEHICLE_CLASSES),
  itemDescription: z.string().trim().max(120).default(""),
  weightKg: z.coerce.number().min(0).max(10000).default(0),
  fragile: z.boolean().default(false),
  senderName: z.string().trim().min(2, "Enter the sender's name").max(60),
  senderPhone: phoneSchema,
  // No recipient means the sender meets the rider at the drop-off.
  recipientName: z.string().trim().max(60).default(""),
  recipientPhone: z.union([phoneSchema, z.literal("")]).default(""),
  notes: z.string().trim().max(300).default(""),
  paymentMethod: z.enum(PAYMENT_METHODS),
  scheduledFor: z
    .string()
    .nullable()
    .default(null)
    .refine((v) => !v || (!Number.isNaN(Date.parse(v)) && Date.parse(v) > Date.now() - 5 * 60_000), "Pick a time in the future"),
}).transform((o) => ({
  ...o,
  itemDescription: o.itemDescription.length >= 2 ? o.itemDescription : SIZE_NAME[o.packageSize],
  recipientName: o.recipientPhone && o.recipientName.length >= 2 ? o.recipientName : o.recipientPhone ? "Recipient" : o.senderName,
  recipientPhone: o.recipientPhone || o.senderPhone,
}));

export type OrderPayload = z.input<typeof orderSchema>;

export function firstError(err: z.ZodError) {
  const issue = err.issues[0];
  return issue ? issue.message : "Please check the form.";
}

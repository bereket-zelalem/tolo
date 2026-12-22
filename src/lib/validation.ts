import { z } from "zod";
import { normalizePhone } from "./format";
import { PACKAGE_SIZES, PAYMENT_METHODS, VEHICLE_CLASSES } from "./types";

const coord = z.object({ lat: z.number(), lng: z.number() });

export const placeSchema = coord.extend({
  label: z.string().trim().min(1, "Choose an area").max(80),
  details: z.string().trim().min(3, "Add a landmark so the rider can find the spot").max(200),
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

export const orderSchema = quoteSchema.extend({
  pickup: placeSchema,
  dropoff: placeSchema,
  vehicleClass: z.enum(VEHICLE_CLASSES),
  itemDescription: z.string().trim().min(2, "Tell us what you're sending").max(120),
  weightKg: z.coerce.number().min(0).max(10000).default(0),
  fragile: z.boolean().default(false),
  senderName: z.string().trim().min(2, "Enter the sender's name").max(60),
  senderPhone: phoneSchema,
  recipientName: z.string().trim().min(2, "Enter the recipient's name").max(60),
  recipientPhone: phoneSchema,
  notes: z.string().trim().max(300).default(""),
  paymentMethod: z.enum(PAYMENT_METHODS),
  scheduledFor: z
    .string()
    .nullable()
    .default(null)
    .refine((v) => !v || (!Number.isNaN(Date.parse(v)) && Date.parse(v) > Date.now() - 5 * 60_000), "Pick a time in the future"),
});

export type OrderPayload = z.input<typeof orderSchema>;

export function firstError(err: z.ZodError) {
  const issue = err.issues[0];
  return issue ? issue.message : "Please check the form.";
}

"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { resetPasswordAction, saveDriver, savePricing, setDispatchRadius } from "@/app/actions/ops";
import { Button, cx, Field, Input, Select, Textarea, VEHICLE_LABEL } from "@/components/ui";
import { VEHICLE_CLASSES, type Driver, type VehicleClassConfig } from "@/lib/types";

function Flash({ state }: { state?: { ok: boolean; message?: string; error?: string } }) {
  if (!state) return null;
  return <p className={cx("text-sm", state.ok ? "text-brand-ink" : "text-danger")}>{state.ok ? state.message ?? "Saved." : state.error}</p>;
}

export function DriverForm({ driver }: { driver?: Driver }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(saveDriver, undefined);
  useEffect(() => {
    if (state?.ok && !driver) router.push("/ops/fleet");
  }, [state, driver, router]);

  return (
    <form action={action} className="space-y-4">
      {driver && <input type="hidden" name="id" value={driver.id} />}
      <Field label="Full name">
        <Input name="name" defaultValue={driver?.name} required />
      </Field>
      <Field label="Phone (used to sign in)">
        <Input name="phone" defaultValue={driver ? "0" + driver.phone.slice(4) : ""} inputMode="tel" placeholder="09… or 07…" required />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Vehicle type">
          <Select name="vehicleClass" defaultValue={driver?.vehicleClass ?? "motorbike"}>
            {VEHICLE_CLASSES.map((v) => (
              <option key={v} value={v}>{VEHICLE_LABEL[v]}</option>
            ))}
          </Select>
        </Field>
        <Field label="Plate / fleet ID">
          <Input name="plate" defaultValue={driver?.plate} placeholder="AA 3-B12345" required />
        </Field>
      </div>
      <Field label="Vehicle model">
        <Input name="vehicleModel" defaultValue={driver?.vehicleModel} placeholder="Bajaj Boxer 150" />
      </Field>
      {driver ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={driver.active} className="size-4 accent-[var(--color-brand)]" /> Active (can sign in and receive jobs)
        </label>
      ) : (
        <Field label="Initial password" hint="Share it with the rider; they sign in with phone + password.">
          <Input name="password" type="text" minLength={6} required />
        </Field>
      )}
      <Flash state={state} />
      <Button disabled={pending}>{driver ? "Save changes" : "Add rider"}</Button>
    </form>
  );
}

export function ResetPassword({ driverId }: { driverId: number }) {
  const [pw, setPw] = useState("");
  const [pending, start] = useTransition();
  const [state, setState] = useState<{ ok: boolean; message?: string; error?: string }>();
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password" className="h-10 text-sm" />
        <Button variant="secondary" disabled={pending || pw.length < 6} onClick={() => start(async () => setState(await resetPasswordAction(driverId, pw)))}>
          Reset
        </Button>
      </div>
      <Flash state={state} />
    </div>
  );
}

export function PricingForm({ vc }: { vc: VehicleClassConfig }) {
  const [state, action, pending] = useActionState(savePricing, undefined);
  const num = (name: keyof VehicleClassConfig, label: string, hint?: string, step = "1") => (
    <Field label={label} hint={hint}>
      <Input name={name} type="number" step={step} min={0} defaultValue={String(vc[name])} required className="tabular" />
    </Field>
  );
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={vc.id} />
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <Field label="Display name">
          <Input name="name" defaultValue={vc.name} required />
        </Field>
        <label className="flex items-center gap-2 self-end pb-3 text-sm">
          <input type="checkbox" name="active" defaultChecked={vc.active} className="size-4 accent-[var(--color-brand)]" /> Bookable
        </label>
      </div>
      <Field label="Description (shown to customers)">
        <Textarea name="description" defaultValue={vc.description} rows={2} />
      </Field>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {num("baseFare", "Base fare (ETB)")}
        {num("perKm", "Per km (ETB)", undefined, "0.5")}
        {num("minFare", "Minimum fare (ETB)")}
        {num("helperFee", "Crew, per person", "0 disables crew")}
        {num("perFloorFee", "Stairs, per floor", "× crew size")}
        {num("speedKmh", "Avg. speed (km/h)", "Used for ETAs")}
        {num("maxWeightKg", "Max load (kg)")}
        {num("maxDistanceKm", "Max distance (km)")}
      </div>
      <div className="flex items-center gap-3">
        <Button disabled={pending}>Save {vc.name}</Button>
        <Flash state={state} />
      </div>
    </form>
  );
}

export function RadiusForm({ value }: { value: number }) {
  const [km, setKm] = useState(String(value));
  const [pending, start] = useTransition();
  const [state, setState] = useState<{ ok: boolean; message?: string; error?: string }>();
  return (
    <div className="flex flex-wrap items-end gap-3">
      <Field label="Auto-dispatch radius (km)" hint="Riders further than this from pickup are never auto-assigned.">
        <Input type="number" min={1} max={50} value={km} onChange={(e) => setKm(e.target.value)} className="w-32 tabular" />
      </Field>
      <Button variant="secondary" className="mb-5" disabled={pending} onClick={() => start(async () => setState(await setDispatchRadius(Number(km))))}>
        Save
      </Button>
      <div className="mb-5"><Flash state={state} /></div>
    </div>
  );
}

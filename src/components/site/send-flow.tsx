"use client";

import { ArrowLeft, ArrowRight, Banknote, Check, Clock, LocateFixed, Minus, Plus, Route, Smartphone, Wallet } from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";
import { placeOrder } from "@/app/actions/customer";
import type { VehicleQuote } from "@/app/api/quote/route";
import { PinPicker } from "@/components/map";
import { Button, Card, cx, Field, Input, Select, Textarea, VehicleIcon } from "@/components/ui";
import { formatBirr, formatKm, formatMinutes, normalizePhone } from "@/lib/format";
import { AREAS, inServiceArea, nearestArea } from "@/lib/geo";
import type { Dict, Lang } from "@/lib/i18n";
import { classCanCarry, PACKAGE_SIZE_INFO } from "@/lib/pricing";
import { PACKAGE_SIZES, type PackageSize, type PaymentMethod, type VehicleClass, type VehicleClassConfig } from "@/lib/types";

interface Spot {
  areaId: string;
  lat: number;
  lng: number;
  details: string;
}
const emptySpot = (): Spot => ({ areaId: "", lat: 0, lng: 0, details: "" });

const PAYMENT_OPTIONS: Array<{ id: PaymentMethod; name: string; icon: typeof Wallet }> = [
  { id: "telebirr", name: "telebirr", icon: Smartphone },
  { id: "cbe_birr", name: "CBE Birr", icon: Smartphone },
  { id: "chapa", name: "Chapa", icon: Wallet },
  { id: "cash", name: "Cash", icon: Banknote },
];

const SENDER_KEY = "tolo.sender";

export function SendFlow({
  t,
  lang,
  classes,
  initialVehicle,
  initialSize,
}: {
  t: Dict;
  lang: Lang;
  classes: VehicleClassConfig[];
  initialVehicle?: VehicleClass;
  initialSize?: PackageSize;
}) {
  const [step, setStep] = useState(0);
  const [editing, setEditing] = useState<"pickup" | "dropoff">("pickup");
  const [pickup, setPickup] = useState<Spot>(emptySpot);
  const [dropoff, setDropoff] = useState<Spot>(emptySpot);
  const [packageSize, setPackageSize] = useState<PackageSize>(initialSize ?? (initialVehicle === "truck" ? "household" : initialVehicle === "car" ? "large" : "small"));
  const [itemDescription, setItemDescription] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [fragile, setFragile] = useState(false);
  const [vehicle, setVehicle] = useState<VehicleClass | null>(initialVehicle ?? null);
  const [helpers, setHelpers] = useState(initialVehicle === "truck" ? 2 : 0);
  const [floorsPickup, setFloorsPickup] = useState(0);
  const [floorsDropoff, setFloorsDropoff] = useState(0);
  const [when, setWhen] = useState<"now" | "later">("now");
  const [scheduledAt, setScheduledAt] = useState("");
  const [sender, setSender] = useState({ name: "", phone: "" });
  const [recipient, setRecipient] = useState({ name: "", phone: "" });
  const [notes, setNotes] = useState("");
  const [payment, setPayment] = useState<PaymentMethod>("telebirr");
  const [quotes, setQuotes] = useState<VehicleQuote[] | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [submitting, startSubmit] = useTransition();

  const areaName = (id: string) => {
    const a = AREAS.find((x) => x.id === id);
    return a ? (lang === "am" ? a.am : a.en) : "";
  };
  const routeReady = !!pickup.areaId && !!dropoff.areaId;

  // Live quotes for every vehicle class whenever the trip changes.
  useEffect(() => {
    if (!routeReady) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setQuoting(true);
      try {
        const res = await fetch("/api/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pickup: { lat: pickup.lat, lng: pickup.lng },
            dropoff: { lat: dropoff.lat, lng: dropoff.lng },
            packageSize,
            helpers,
            floorsPickup,
            floorsDropoff,
          }),
          signal: ctrl.signal,
        });
        const json = (await res.json()) as { quotes?: VehicleQuote[] };
        setQuotes(json.quotes ?? null);
      } catch {
        /* aborted or offline; keep the previous quotes */
      } finally {
        if (!ctrl.signal.aborted) setQuoting(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [routeReady, pickup.lat, pickup.lng, dropoff.lat, dropoff.lng, packageSize, helpers, floorsPickup, floorsDropoff]);

  // The chosen vehicle falls back to the smallest one that can do the trip.
  const selectedQuote = quotes?.find((q) => q.id === vehicle && q.ok) ?? quotes?.find((q) => q.ok) ?? null;
  const chosen = (selectedQuote?.id as VehicleClass | undefined) ?? vehicle;
  const vc = classes.find((c) => c.id === chosen) ?? null;
  const anyDistance = quotes?.find((q) => q.distanceKm != null)?.distanceKm ?? null;

  const setSpot = (which: "pickup" | "dropoff", patch: Partial<Spot>) =>
    (which === "pickup" ? setPickup : setDropoff)((s) => ({ ...s, ...patch }));

  const chooseArea = (which: "pickup" | "dropoff", id: string) => {
    const a = AREAS.find((x) => x.id === id);
    if (!a) return setSpot(which, { areaId: "" });
    setSpot(which, { areaId: id, lat: a.lat, lng: a.lng });
    setEditing(which);
  };

  const locate = (which: "pickup" | "dropoff") => {
    if (!navigator.geolocation) return setError("Location isn't available on this device.");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        if (!inServiceArea(lat, lng)) return setError("You seem to be outside Addis Ababa. Choose an area instead.");
        setSpot(which, { areaId: nearestArea(lat, lng).id, lat, lng });
        setEditing(which);
      },
      () => setError("We couldn't get your location. Choose an area instead."),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  // ---- per-step validation -------------------------------------------------
  const stepErrors = useMemo(() => {
    const e: Record<string, string> = {};
    if (step === 0) {
      if (!pickup.areaId) e.pickupArea = t.required;
      if (!dropoff.areaId) e.dropoffArea = t.required;
      if (pickup.details.trim().length < 3) e.pickupDetails = t.required;
      if (dropoff.details.trim().length < 3) e.dropoffDetails = t.required;
    }
    if (step === 1) {
      if (itemDescription.trim().length < 2) e.item = t.required;
      if (!selectedQuote) e.vehicle = t.quote_error;
      if (when === "later" && !scheduledAt) e.when = t.required;
    }
    if (step === 2) {
      if (sender.name.trim().length < 2) e.senderName = t.required;
      if (!normalizePhone(sender.phone)) e.senderPhone = t.bad_phone;
      if (recipient.name.trim().length < 2) e.recipientName = t.required;
      if (!normalizePhone(recipient.phone)) e.recipientPhone = t.bad_phone;
    }
    return e;
  }, [step, pickup, dropoff, itemDescription, selectedQuote, when, scheduledAt, sender, recipient, t]);
  const err = (k: string) => (touched ? stepErrors[k] : undefined);

  const next = () => {
    setTouched(true);
    setError(null);
    if (Object.keys(stepErrors).length) return;
    if (step === 1 && when === "later" && Date.parse(scheduledAt) < Date.now()) {
      setError("Pick a time in the future.");
      return;
    }
    if (step === 1 && !sender.name) {
      // Prefill the sender from the last booking on this device.
      try {
        const saved = JSON.parse(localStorage.getItem(SENDER_KEY) ?? "null");
        if (saved?.name) setSender(saved);
      } catch {}
    }
    setTouched(false);
    setStep((s) => Math.min(3, s + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const back = () => {
    setError(null);
    setStep((s) => Math.max(0, s - 1));
  };

  const submit = () => {
    if (!chosen) return;
    setError(null);
    startSubmit(async () => {
      try {
        localStorage.setItem(SENDER_KEY, JSON.stringify(sender));
      } catch {}
      const res = await placeOrder({
        pickup: { label: AREAS.find((a) => a.id === pickup.areaId)!.en, details: pickup.details, lat: pickup.lat, lng: pickup.lng },
        dropoff: { label: AREAS.find((a) => a.id === dropoff.areaId)!.en, details: dropoff.details, lat: dropoff.lat, lng: dropoff.lng },
        packageSize,
        vehicleClass: chosen,
        itemDescription,
        weightKg: Number(weightKg) || PACKAGE_SIZE_INFO[packageSize].typicalKg,
        fragile,
        helpers,
        floorsPickup,
        floorsDropoff,
        senderName: sender.name,
        senderPhone: sender.phone,
        recipientName: recipient.name,
        recipientPhone: recipient.phone,
        notes,
        paymentMethod: payment,
        scheduledFor: when === "later" && scheduledAt ? new Date(scheduledAt).toISOString() : null,
      });
      if (res.ok) window.location.assign(res.redirectTo);
      else setError(res.error);
    });
  };

  const steps = [t.step_route, t.step_item, t.step_contacts, t.step_review];
  const editingSpot = editing === "pickup" ? pickup : dropoff;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <ol className="mb-8 flex items-center gap-2 overflow-x-auto text-sm">
        {steps.map((label, i) => (
          <li key={label} className="flex items-center gap-2 whitespace-nowrap">
            <button
              type="button"
              disabled={i >= step}
              onClick={() => setStep(i)}
              className={cx(
                "flex items-center gap-2 rounded-full px-3 py-1.5",
                i === step ? "bg-ink text-white" : i < step ? "bg-brand-soft text-brand-ink" : "text-muted",
              )}
            >
              <span className={cx("grid size-5 place-items-center rounded-full text-[11px] font-semibold", i === step ? "bg-white/20" : i < step ? "bg-brand text-white" : "border border-line-strong")}>
                {i < step ? <Check className="size-3" /> : i + 1}
              </span>
              {label}
            </button>
            {i < steps.length - 1 && <span className="h-px w-6 bg-line-strong" />}
          </li>
        ))}
      </ol>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          {step === 0 && (
            <>
              {(["pickup", "dropoff"] as const).map((which) => {
                const spot = which === "pickup" ? pickup : dropoff;
                return (
                  <Card key={which} className={cx("p-5 transition-shadow", editing === which && spot.areaId && "ring-2 ring-brand/20")}>
                    <div className="mb-4 flex items-center gap-2">
                      <span className={cx("grid size-6 place-items-center text-xs font-semibold text-white", which === "pickup" ? "rounded-full bg-brand" : "rounded-md bg-ink")}>
                        {which === "pickup" ? "A" : "B"}
                      </span>
                      <h2 className="font-semibold">{which === "pickup" ? t.pickup : t.dropoff}</h2>
                      <button type="button" onClick={() => locate(which)} className="ml-auto inline-flex items-center gap-1.5 text-sm text-brand hover:underline">
                        <LocateFixed className="size-4" /> {t.use_location}
                      </button>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-[220px_1fr]">
                      <Field label={t.area} error={err(which === "pickup" ? "pickupArea" : "dropoffArea")}>
                        <Select value={spot.areaId} onChange={(e) => chooseArea(which, e.target.value)}>
                          <option value="">{t.choose_area}</option>
                          {[...AREAS]
                            .sort((a, b) => (lang === "am" ? a.am.localeCompare(b.am) : a.en.localeCompare(b.en)))
                            .map((a) => (
                              <option key={a.id} value={a.id}>
                                {lang === "am" ? a.am : a.en}
                              </option>
                            ))}
                        </Select>
                      </Field>
                      <Field label={t.landmark} error={err(which === "pickup" ? "pickupDetails" : "dropoffDetails")}>
                        <Input
                          value={spot.details}
                          onChange={(e) => setSpot(which, { details: e.target.value })}
                          onFocus={() => spot.areaId && setEditing(which)}
                          placeholder={t.landmark_ph}
                          maxLength={200}
                        />
                      </Field>
                    </div>
                  </Card>
                );
              })}

              {(pickup.areaId || dropoff.areaId) && (
                <Card className="overflow-hidden">
                  <div className="flex items-center gap-1 border-b border-line p-2">
                    {(["pickup", "dropoff"] as const).map((which) => {
                      const spot = which === "pickup" ? pickup : dropoff;
                      return (
                        <button
                          key={which}
                          type="button"
                          disabled={!spot.areaId}
                          onClick={() => setEditing(which)}
                          className={cx("rounded-lg px-3 py-1.5 text-sm disabled:opacity-40", editing === which ? "bg-ink text-white" : "text-ink-2 hover:bg-black/5")}
                        >
                          {which === "pickup" ? t.pickup : t.dropoff}
                          {spot.areaId && <span className="opacity-70"> · {areaName(spot.areaId)}</span>}
                        </button>
                      );
                    })}
                  </div>
                  {editingSpot.areaId ? (
                    <PinPicker
                      key={editing}
                      kind={editing}
                      value={{ lat: editingSpot.lat, lng: editingSpot.lng }}
                      onChange={(p) => {
                        if (!inServiceArea(p.lat, p.lng)) return setError("We currently deliver within Addis Ababa only.");
                        setError(null);
                        setSpot(editing, { lat: p.lat, lng: p.lng });
                      }}
                      className="h-72 w-full sm:h-80"
                    />
                  ) : (
                    <div className="grid h-72 place-items-center text-sm text-muted">{t.choose_area}</div>
                  )}
                  <p className="px-4 py-2.5 text-xs text-muted">{t.map_hint}</p>
                </Card>
              )}
            </>
          )}

          {step === 1 && (
            <>
              <Card className="p-5">
                <Field label={t.what_sending} error={err("item")}>
                  <Input value={itemDescription} onChange={(e) => setItemDescription(e.target.value)} placeholder={t.item_ph} maxLength={120} />
                </Field>
                <div className="mt-5">
                  <span className="mb-2 block text-[13px] font-medium text-ink-2">{t.size}</span>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {PACKAGE_SIZES.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          setPackageSize(s);
                          if (s === "household") setHelpers((h) => Math.max(h, 2));
                        }}
                        className={cx(
                          "rounded-xl border px-3 py-2.5 text-left transition-colors",
                          packageSize === s ? "border-ink bg-ink text-white" : "border-line-strong bg-card hover:border-ink/40",
                        )}
                      >
                        <span className="block text-sm font-medium">{PACKAGE_SIZE_INFO[s].label}</span>
                        <span className={cx("block text-xs", packageSize === s ? "text-white/70" : "text-muted")}>{PACKAGE_SIZE_INFO[s].hint}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <Field label={t.weight}>
                    <Input type="number" inputMode="decimal" min={0} value={weightKg} onChange={(e) => setWeightKg(e.target.value)} placeholder={String(PACKAGE_SIZE_INFO[packageSize].typicalKg)} />
                  </Field>
                  <label className="flex items-center gap-3 self-end rounded-xl border border-line-strong px-3 h-11 text-sm cursor-pointer">
                    <input type="checkbox" checked={fragile} onChange={(e) => setFragile(e.target.checked)} className="size-4 accent-[var(--color-brand)]" />
                    {t.fragile}
                  </label>
                </div>
              </Card>

              <Card className="p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-semibold">{t.vehicle}</h2>
                  {quoting && <span className="text-xs text-muted">…</span>}
                </div>
                {err("vehicle") && <p className="mb-3 text-sm text-danger">{err("vehicle")}</p>}
                <div className="grid gap-2">
                  {classes.map((c) => {
                    const q = quotes?.find((x) => x.id === c.id);
                    const disabled = !q?.ok;
                    const why = !classCanCarry(c.id, packageSize) ? t.too_small : q?.reason === "distance" ? t.too_far : q?.error;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => setVehicle(c.id)}
                        className={cx(
                          "flex items-center gap-4 rounded-xl border p-3.5 text-left transition-colors",
                          chosen === c.id && !disabled ? "border-brand bg-brand-soft/60 ring-1 ring-brand" : "border-line-strong hover:border-ink/40",
                          disabled && "opacity-50 cursor-not-allowed hover:border-line-strong",
                        )}
                      >
                        <span className={cx("grid size-11 place-items-center rounded-xl", chosen === c.id && !disabled ? "bg-brand text-white" : "bg-paper")}>
                          <VehicleIcon cls={c.id} className="size-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{c.name}</span>
                          <span className="block truncate text-xs text-muted">{disabled && why ? why : c.description}</span>
                        </span>
                        <span className="text-right">
                          {q?.ok ? (
                            <>
                              <span className="block font-semibold tabular">{formatBirr(q.total!)}</span>
                              <span className="block text-xs text-muted tabular">~{formatMinutes(q.etaMinutes!)}</span>
                            </>
                          ) : (
                            <span className="text-xs text-muted">—</span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {vc && vc.helperFee > 0 && (
                  <div className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-3">
                    <Stepper label={t.helpers} value={helpers} onChange={setHelpers} max={6} hint={`${formatBirr(vc.helperFee)} / ${lang === "am" ? "ሰው" : "person"}`} />
                    {vc.perFloorFee > 0 && (
                      <>
                        <Stepper label={t.floors_pickup} value={floorsPickup} onChange={setFloorsPickup} max={20} />
                        <Stepper label={t.floors_dropoff} value={floorsDropoff} onChange={setFloorsDropoff} max={20} />
                      </>
                    )}
                  </div>
                )}
              </Card>

              <Card className="p-5">
                <h2 className="mb-3 font-semibold">{t.when}</h2>
                <div className="flex flex-wrap gap-2">
                  {(["now", "later"] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setWhen(w)}
                      className={cx("inline-flex items-center gap-2 rounded-xl border px-4 h-11 text-sm", when === w ? "border-ink bg-ink text-white" : "border-line-strong hover:border-ink/40")}
                    >
                      <Clock className="size-4" /> {w === "now" ? t.now : t.schedule}
                    </button>
                  ))}
                  {when === "later" && (
                    <Input
                      type="datetime-local"
                      value={scheduledAt}
                      onChange={(e) => setScheduledAt(e.target.value)}
                      className={cx("w-auto", err("when") && "border-danger")}
                    />
                  )}
                </div>
              </Card>
            </>
          )}

          {step === 2 && (
            <>
              {(["sender", "recipient"] as const).map((who) => {
                const v = who === "sender" ? sender : recipient;
                const set = who === "sender" ? setSender : setRecipient;
                return (
                  <Card key={who} className="p-5">
                    <h2 className="mb-4 font-semibold">{who === "sender" ? t.sender : t.recipient}</h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label={t.name} error={err(`${who}Name`)}>
                        <Input value={v.name} onChange={(e) => set({ ...v, name: e.target.value })} autoComplete={who === "sender" ? "name" : "off"} maxLength={60} />
                      </Field>
                      <Field label={t.phone} error={err(`${who}Phone`)}>
                        <Input
                          value={v.phone}
                          onChange={(e) => set({ ...v, phone: e.target.value })}
                          inputMode="tel"
                          autoComplete={who === "sender" ? "tel" : "off"}
                          placeholder={t.phone_ph}
                          maxLength={16}
                        />
                      </Field>
                    </div>
                  </Card>
                );
              })}
              <Card className="p-5">
                <Field label={t.notes}>
                  <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} rows={3} />
                </Field>
              </Card>
            </>
          )}

          {step === 3 && (
            <>
              <Card className="divide-y divide-line">
                <ReviewRow label={t.pickup} value={`${areaName(pickup.areaId)} — ${pickup.details}`} sub={`${sender.name} · ${sender.phone}`} />
                <ReviewRow label={t.dropoff} value={`${areaName(dropoff.areaId)} — ${dropoff.details}`} sub={`${recipient.name} · ${recipient.phone}`} />
                <ReviewRow
                  label={t.what_sending}
                  value={`${itemDescription} · ${PACKAGE_SIZE_INFO[packageSize].label}${fragile ? " · fragile" : ""}`}
                  sub={`${vc?.name ?? ""}${helpers && vc?.helperFee ? ` · ${helpers} crew` : ""}${when === "later" && scheduledAt ? ` · ${new Date(scheduledAt).toLocaleString()}` : ""}`}
                />
              </Card>
              <Card className="p-5">
                <h2 className="mb-3 font-semibold">{t.payment}</h2>
                <div className="grid gap-2 sm:grid-cols-2">
                  {PAYMENT_OPTIONS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPayment(p.id)}
                      className={cx(
                        "flex items-center gap-3 rounded-xl border p-3.5 text-left",
                        payment === p.id ? "border-brand bg-brand-soft/60 ring-1 ring-brand" : "border-line-strong hover:border-ink/40",
                      )}
                    >
                      <span className={cx("grid size-9 place-items-center rounded-lg", payment === p.id ? "bg-brand text-white" : "bg-paper")}>
                        <p.icon className="size-4" />
                      </span>
                      <span>
                        <span className="block text-sm font-medium">{p.name}</span>
                        <span className="block text-xs text-muted">{p.id === "cash" ? t.pay_cash_hint : t.pay_wallet_hint}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </Card>
            </>
          )}

          {error && <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}

          <div className="flex items-center gap-3">
            {step > 0 && (
              <Button variant="secondary" size="lg" onClick={back} type="button">
                <ArrowLeft className="size-4" /> {t.back}
              </Button>
            )}
            {step < 3 ? (
              <Button size="lg" onClick={next} type="button" className="ml-auto">
                {t.continue} <ArrowRight className="size-4" />
              </Button>
            ) : (
              <Button size="lg" onClick={submit} disabled={submitting || !selectedQuote} type="button" className="ml-auto">
                {submitting ? "…" : payment === "cash" ? t.book : t.book_pay}
                {selectedQuote && !submitting && <span className="tabular opacity-80">· {formatBirr(selectedQuote.total!)}</span>}
              </Button>
            )}
          </div>
        </div>

        <aside className="lg:sticky lg:top-20 h-fit">
          <Card className="p-5">
            <div className="flex items-start gap-3 text-sm">
              <div className="mt-1 flex flex-col items-center">
                <span className="size-2.5 rounded-full bg-brand" />
                <span className="my-1 h-8 border-l border-dashed border-line-strong" />
                <span className="size-2.5 rounded-sm bg-ink" />
              </div>
              <div className="min-w-0 flex-1 space-y-5">
                <p className={cx("truncate", !pickup.areaId && "text-muted")}>{areaName(pickup.areaId) || t.pickup}</p>
                <p className={cx("truncate", !dropoff.areaId && "text-muted")}>{areaName(dropoff.areaId) || t.dropoff}</p>
              </div>
            </div>
            {anyDistance != null && (
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm">
                <div>
                  <p className="text-xs text-muted">{t.distance}</p>
                  <p className="font-medium tabular flex items-center gap-1"><Route className="size-3.5 text-muted" /> {formatKm(anyDistance)}</p>
                </div>
                {selectedQuote && (
                  <div>
                    <p className="text-xs text-muted">{t.eta}</p>
                    <p className="font-medium tabular">~{formatMinutes(selectedQuote.etaMinutes!)}</p>
                  </div>
                )}
              </div>
            )}
            {selectedQuote ? (
              <div className="mt-4 border-t border-line pt-4">
                <ul className="space-y-1.5 text-sm">
                  {selectedQuote.lines!.map((l) => (
                    <li key={l.label} className="flex justify-between gap-3 text-ink-2">
                      <span>{l.label}</span>
                      <span className="tabular">{formatBirr(l.amount)}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
                  <span className="text-sm font-medium">{t.price}</span>
                  <span className="text-2xl font-semibold tabular">{formatBirr(selectedQuote.total!)}</span>
                </div>
                {selectedQuote.peak && <p className="mt-2 text-xs text-[#8a5a00]">{t.peak}</p>}
              </div>
            ) : (
              <p className="mt-4 border-t border-line pt-4 text-sm text-muted">{routeReady ? (quoting ? "…" : t.quote_error) : t.map_hint}</p>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Stepper({ label, value, onChange, max, hint }: { label: string; value: number; onChange: (n: number) => void; max: number; hint?: string }) {
  return (
    <div>
      <span className="mb-1.5 block text-[13px] font-medium text-ink-2">{label}</span>
      <div className="flex h-11 items-center rounded-xl border border-line-strong">
        <button type="button" aria-label="Decrease" onClick={() => onChange(Math.max(0, value - 1))} className="grid h-full w-11 place-items-center text-ink-2 hover:bg-black/5 rounded-l-xl">
          <Minus className="size-4" />
        </button>
        <span className="flex-1 text-center font-medium tabular">{value}</span>
        <button type="button" aria-label="Increase" onClick={() => onChange(Math.min(max, value + 1))} className="grid h-full w-11 place-items-center text-ink-2 hover:bg-black/5 rounded-r-xl">
          <Plus className="size-4" />
        </button>
      </div>
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </div>
  );
}

function ReviewRow({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="px-5 py-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-0.5 font-medium">{value}</p>
      {sub && <p className="text-sm text-ink-2">{sub}</p>}
    </div>
  );
}

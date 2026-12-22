"use client";

import { Banknote, ChevronDown, Clock, Minus, Plus, Route, SlidersHorizontal, Smartphone, Wallet } from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useState, useTransition } from "react";
import { placeOrder } from "@/app/actions/customer";
import type { VehicleQuote } from "@/app/api/quote/route";
import { emptySpot, isSet, rememberPlaces, RoutePicker, type SavedPlace, type Spot } from "@/components/site/route-picker";
import { Button, Card, cx, Field, Input, Textarea } from "@/components/ui";
import { formatBirr, formatKm, formatMinutes, normalizePhone } from "@/lib/format";
import type { Dict, Lang } from "@/lib/i18n";
import { classCanCarry, PACKAGE_SIZE_INFO } from "@/lib/pricing";
import { PACKAGE_SIZES, type PackageSize, type PaymentMethod, type VehicleClass, type VehicleClassConfig } from "@/lib/types";


const PAYMENT_OPTIONS: Array<{ id: PaymentMethod; name: string; icon: typeof Wallet }> = [
  { id: "cash", name: "Cash", icon: Banknote },
  { id: "telebirr", name: "telebirr", icon: Smartphone },
  { id: "cbe_birr", name: "CBE Birr", icon: Smartphone },
  { id: "chapa", name: "Chapa", icon: Wallet },
];

const ART: Record<VehicleClass, string> = {
  bicycle: "/art/rider-bicycle.webp",
  motorbike: "/art/rider-motorbike.webp",
  car: "/art/driver-van.webp",
  truck: "/art/movers-truck.webp",
};

const SENDER_KEY = "tolo.sender";

export function SendFlow({
  t,
  lang,
  classes,
  initialVehicle,
  initialSize,
  saved = [],
  account,
}: {
  t: Dict;
  lang: Lang;
  classes: VehicleClassConfig[];
  initialVehicle?: VehicleClass;
  initialSize?: PackageSize;
  saved?: SavedPlace[];
  /** Signed-in customer, used to prefill the sender. */
  account?: { name: string; phone: string } | null;
}) {
  const [step, setStep] = useState(0);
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
  const [sender, setSender] = useState(account ? { name: account.name, phone: account.phone } : { name: "", phone: "" });
  const [recipient, setRecipient] = useState({ name: "", phone: "" });
  const [notes, setNotes] = useState("");
  const [payment, setPayment] = useState<PaymentMethod>("cash");
  const [quotes, setQuotes] = useState<VehicleQuote[] | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [submitting, startSubmit] = useTransition();

  const routeReady = isSet(pickup) && isSet(dropoff);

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

  // ---- validation: only the route, a vehicle and a way to reach the sender are required ----
  const [more, setMore] = useState(false);
  const [someoneElse, setSomeoneElse] = useState(false);
  const [editSender, setEditSender] = useState(!account);
  const stepErrors = useMemo(() => {
    const e: Record<string, string> = {};
    if (step === 0) {
      if (!isSet(pickup)) e.pickup = t.required;
      if (!isSet(dropoff)) e.dropoff = t.required;
    }
    if (step === 1) {
      if (!selectedQuote) e.vehicle = t.quote_error;
      if (when === "later" && !scheduledAt) e.when = t.required;
      if (sender.name.trim().length < 2) e.senderName = t.required;
      if (!normalizePhone(sender.phone)) e.senderPhone = t.bad_phone;
      if (someoneElse && !normalizePhone(recipient.phone)) e.recipientPhone = t.bad_phone;
    }
    return e;
  }, [step, pickup, dropoff, selectedQuote, when, scheduledAt, sender, recipient, someoneElse, t]);
  const err = (k: string) => (touched ? stepErrors[k] : undefined);

  const next = () => {
    setTouched(true);
    setError(null);
    if (Object.keys(stepErrors).length) {
      setError(t.route_missing);
      return;
    }
    // Prefill the sender from the last booking on this device.
    if (!account && !sender.name) {
      try {
        const last = JSON.parse(localStorage.getItem(SENDER_KEY) ?? "null");
        if (last?.name) {
          setSender(last);
          setEditSender(false);
        }
      } catch {}
    }
    setTouched(false);
    setStep(1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submit = () => {
    setTouched(true);
    setError(null);
    if (Object.keys(stepErrors).length || !chosen) {
      if (stepErrors.senderName || stepErrors.senderPhone) setEditSender(true);
      if (stepErrors.recipientPhone) setMore(true);
      setError(stepErrors.vehicle ?? stepErrors.when ?? stepErrors.senderPhone ?? stepErrors.senderName ?? stepErrors.recipientPhone ?? null);
      return;
    }
    if (when === "later" && Date.parse(scheduledAt) < Date.now()) {
      setError("Pick a time in the future.");
      return;
    }
    startSubmit(async () => {
      try {
        localStorage.setItem(SENDER_KEY, JSON.stringify(sender));
      } catch {}
      rememberPlaces(pickup, dropoff);
      const res = await placeOrder({
        pickup: { label: pickup.label, details: pickup.details, lat: pickup.lat, lng: pickup.lng },
        dropoff: { label: dropoff.label, details: dropoff.details, lat: dropoff.lat, lng: dropoff.lng },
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
        recipientName: someoneElse ? recipient.name : "",
        recipientPhone: someoneElse ? recipient.phone : "",
        notes,
        paymentMethod: payment,
        scheduledFor: when === "later" && scheduledAt ? new Date(scheduledAt).toISOString() : null,
      });
      if (res.ok) window.location.assign(res.redirectTo);
      else setError(res.error);
    });
  };

  if (step === 0)
    return (
      <div className="mx-auto max-w-6xl px-4 py-8">
        <RoutePicker
          t={t}
          pickup={pickup}
          dropoff={dropoff}
          setSpot={setSpot}
          saved={saved}
          errors={touched ? { pickup: stepErrors.pickup, dropoff: stepErrors.dropoff } : {}}
          onDone={next}
        />
        {error && <p className="mt-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
      </div>
    );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-5">
          {/* Route summary */}
          <Card className="divide-y divide-line">
            {(["pickup", "dropoff"] as const).map((w) => {
              const sp = w === "pickup" ? pickup : dropoff;
              return (
                <button key={w} type="button" onClick={() => setStep(0)} className="flex w-full items-center gap-4 px-5 py-4 text-left hover:bg-black/[.02]">
                  <span className={cx("grid size-7 shrink-0 place-items-center text-xs font-bold text-white", w === "pickup" ? "rounded-full bg-brand" : "rounded-md bg-ink")}>{w === "pickup" ? "A" : "B"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[17px] font-semibold">{sp.label}</span>
                    {sp.details && <span className="block truncate text-sm text-muted">{sp.details}</span>}
                  </span>
                  <span className="text-sm font-semibold text-brand">{t.change_route}</span>
                </button>
              );
            })}
          </Card>

          <h1 className="text-2xl font-bold tracking-tight">{t.step_ride}</h1>
          {err("vehicle") && <p className="text-sm text-danger">{err("vehicle")}</p>}
          <div className="grid gap-3">
            {classes.map((c) => {
              const q = quotes?.find((x) => x.id === c.id);
              const disabled = !q?.ok;
              const on = chosen === c.id && !disabled;
              const why = !classCanCarry(c.id, packageSize) ? t.too_small : q?.reason === "distance" ? t.too_far : q?.error;
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setVehicle(c.id);
                    if (c.id === "truck") setHelpers((h) => Math.max(h, 2));
                  }}
                  className={cx(
                    "flex min-h-24 items-center gap-4 rounded-2xl border bg-card px-4 py-3 text-left transition",
                    on ? "border-brand bg-brand-soft/70 ring-2 ring-brand" : "border-line hover:border-ink/30",
                    disabled && "cursor-not-allowed opacity-40",
                  )}
                >
                  <Image src={ART[c.id]} alt="" width={96} height={80} className="h-20 w-24 shrink-0 object-contain" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-bold">{c.name}</span>
                    <span className="block truncate text-sm text-muted">{disabled && why ? why : q?.ok ? `${formatMinutes(q.etaMinutes!)} · ${formatKm(q.distanceKm!)}` : c.description}</span>
                  </span>
                  {q?.ok && <span className="text-xl font-bold tabular">{formatBirr(q.total!)}</span>}
                </button>
              );
            })}
            {!quotes && quoting && <p className="py-6 text-center text-muted">…</p>}
          </div>

          {vc && vc.helperFee > 0 && (
            <Card className="grid gap-4 p-5 sm:grid-cols-3">
              <Stepper label={t.helpers} value={helpers} onChange={setHelpers} max={6} hint={`${formatBirr(vc.helperFee)} / ${lang === "am" ? "ሰው" : "person"}`} />
              {vc.perFloorFee > 0 && (
                <>
                  <Stepper label={t.floors_pickup} value={floorsPickup} onChange={setFloorsPickup} max={20} />
                  <Stepper label={t.floors_dropoff} value={floorsDropoff} onChange={setFloorsDropoff} max={20} />
                </>
              )}
            </Card>
          )}

          <Card className="p-5">
            <div className="flex flex-wrap items-center gap-2">
              {(["now", "later"] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setWhen(w)}
                  className={cx("inline-flex h-12 items-center gap-2 rounded-full border px-5 font-semibold", when === w ? "border-ink bg-ink text-white" : "border-line-strong hover:border-ink/40")}
                >
                  <Clock className="size-4" /> {w === "now" ? t.now : t.schedule}
                </button>
              ))}
              {when === "later" && (
                <Input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} className={cx("h-12 w-auto", err("when") && "border-danger")} />
              )}
            </div>
          </Card>

          {/* Sender: one line when we know who you are */}
          <Card className="p-5">
            {editSender ? (
              <>
                <h2 className="mb-4 font-semibold">{t.your_details}</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t.name} error={err("senderName")}>
                    <Input value={sender.name} onChange={(e) => setSender({ ...sender, name: e.target.value })} autoComplete="name" maxLength={60} className="h-12" />
                  </Field>
                  <Field label={t.phone} error={err("senderPhone")}>
                    <Input value={sender.phone} onChange={(e) => setSender({ ...sender, phone: e.target.value })} inputMode="tel" autoComplete="tel" placeholder={t.phone_ph} maxLength={16} className="h-12" />
                  </Field>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-3">
                <span className="text-sm text-muted">{t.sending_as}</span>
                <span className="font-semibold">{sender.name} · {sender.phone}</span>
                {!account && (
                  <button type="button" onClick={() => setEditSender(true)} className="ml-auto text-sm font-semibold text-brand">
                    {t.change_route}
                  </button>
                )}
              </div>
            )}
          </Card>

          <Card>
            <button type="button" onClick={() => setMore(!more)} className="flex w-full items-center gap-4 px-5 py-4 text-left">
              <SlidersHorizontal className="size-5 text-ink-2" />
              <span className="flex-1">
                <span className="block font-semibold">{t.more_options}</span>
                <span className="block text-sm text-muted">{t.more_options_sub}</span>
              </span>
              <ChevronDown className={cx("size-5 text-muted transition", more && "rotate-180")} />
            </button>
            {more && (
              <div className="space-y-5 border-t border-line p-5">
                <Field label={t.what_sending}>
                  <Input value={itemDescription} onChange={(e) => setItemDescription(e.target.value)} placeholder={t.item_ph} maxLength={120} className="h-12" />
                </Field>
                <div>
                  <span className="mb-2 block text-[13px] font-medium text-ink-2">{t.size}</span>
                  <div className="flex flex-wrap gap-2">
                    {PACKAGE_SIZES.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => {
                          setPackageSize(sz);
                          if (sz === "household") setHelpers((h) => Math.max(h, 2));
                        }}
                        className={cx("h-11 rounded-full border px-4 text-sm font-semibold", packageSize === sz ? "border-ink bg-ink text-white" : "border-line-strong hover:border-ink/40")}
                      >
                        {PACKAGE_SIZE_INFO[sz].label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t.weight}>
                    <Input type="number" inputMode="decimal" min={0} value={weightKg} onChange={(e) => setWeightKg(e.target.value)} placeholder={String(PACKAGE_SIZE_INFO[packageSize].typicalKg)} className="h-12" />
                  </Field>
                  <label className="flex h-12 cursor-pointer items-center gap-3 self-end rounded-xl border border-line-strong px-3 text-sm">
                    <input type="checkbox" checked={fragile} onChange={(e) => setFragile(e.target.checked)} className="size-4 accent-[var(--color-brand)]" />
                    {t.fragile}
                  </label>
                </div>
                <label className="flex cursor-pointer items-start gap-3">
                  <input type="checkbox" checked={someoneElse} onChange={(e) => setSomeoneElse(e.target.checked)} className="mt-1 size-4 accent-[var(--color-brand)]" />
                  <span>
                    <span className="block font-medium">{t.someone_else}</span>
                    <span className="block text-sm text-muted">{t.someone_else_sub}</span>
                  </span>
                </label>
                {someoneElse && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={t.name}>
                      <Input value={recipient.name} onChange={(e) => setRecipient({ ...recipient, name: e.target.value })} autoComplete="off" maxLength={60} className="h-12" />
                    </Field>
                    <Field label={t.phone} error={err("recipientPhone")}>
                      <Input value={recipient.phone} onChange={(e) => setRecipient({ ...recipient, phone: e.target.value })} inputMode="tel" autoComplete="off" placeholder={t.phone_ph} maxLength={16} className="h-12" />
                    </Field>
                  </div>
                )}
                <Field label={t.notes}>
                  <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} rows={2} />
                </Field>
              </div>
            )}
          </Card>
        </div>

        {/* Summary, payment and the one button */}
        <aside className="h-fit lg:sticky lg:top-20">
          <Card className="p-5">
            {anyDistance != null && (
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-muted">{t.distance}</p>
                  <p className="flex items-center gap-1 font-medium tabular"><Route className="size-3.5 text-muted" /> {formatKm(anyDistance)}</p>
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
                  <span className="text-3xl font-bold tabular">{formatBirr(selectedQuote.total!)}</span>
                </div>
                {selectedQuote.peak && <p className="mt-2 text-xs text-[#8a5a00]">{t.peak}</p>}
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted">{quoting ? "…" : t.quote_error}</p>
            )}

            <div className="mt-5 border-t border-line pt-4">
              <p className="mb-2 text-sm font-semibold">{t.payment}</p>
              <div className="flex flex-wrap gap-2">
                {PAYMENT_OPTIONS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPayment(p.id)}
                    className={cx("inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold", payment === p.id ? "border-ink bg-ink text-white" : "border-line-strong hover:border-ink/40")}
                  >
                    <p.icon className="size-4" /> {p.name}
                  </button>
                ))}
              </div>
            </div>

            {error && <p className="mt-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
            <Button size="lg" onClick={submit} disabled={submitting || !selectedQuote} type="button" className="mt-5 h-14 w-full text-base">
              {submitting ? "…" : payment === "cash" ? t.book : t.book_pay}
              {selectedQuote && !submitting && <span className="tabular opacity-80">· {formatBirr(selectedQuote.total!)}</span>}
            </Button>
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

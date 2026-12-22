"use client";

import { Navigation, PackageCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { acceptJob, completeDelivery, declineJob, markPickedUp, setOnline } from "@/app/actions/rider";
import { Button, cx, Input } from "@/components/ui";
import { formatBirr } from "@/lib/format";
import type { OrderStatus } from "@/lib/types";

export function OnlineToggle({ online }: { online: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button
        type="button"
        role="switch"
        aria-checked={online}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const res = await setOnline(!online);
            if (!res.ok) setError(res.error);
          })
        }
        className={cx(
          "flex w-full items-center justify-between rounded-2xl px-5 py-4 text-left transition-colors",
          online ? "bg-brand text-white" : "bg-ink text-white",
          pending && "opacity-70",
        )}
      >
        <span>
          <span className="block text-lg font-semibold">{online ? "You're online" : "You're offline"}</span>
          <span className="block text-sm text-white/70">{online ? "Receiving jobs near you" : "Go online to start receiving jobs"}</span>
        </span>
        <span className={cx("relative h-7 w-12 rounded-full transition-colors", online ? "bg-white/30" : "bg-white/20")}>
          <span className={cx("absolute top-1 size-5 rounded-full bg-white transition-all", online ? "left-6" : "left-1")} />
        </span>
      </button>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}

/** Streams the phone's GPS position to the server while the rider is online. */
export function LocationReporter({ online }: { online: boolean }) {
  const last = useRef(0);
  const [state, setState] = useState<"idle" | "ok" | "denied" | "outside">("idle");
  useEffect(() => {
    if (!online || !("geolocation" in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      async (pos) => {
        const now = Date.now();
        if (now - last.current < 10_000) return;
        last.current = now;
        const res = await fetch("/api/rider/location", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        }).catch(() => null);
        const json = (await res?.json().catch(() => null)) as { ok?: boolean; reason?: string } | null;
        setState(json?.ok ? "ok" : json?.reason === "outside_service_area" ? "outside" : "idle");
      },
      () => setState("denied"),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [online]);

  if (!online) return null;
  const text = {
    idle: "Waiting for GPS…",
    ok: "Sharing live location",
    denied: "Location permission denied. Dispatch can't see you on the map.",
    outside: "Your GPS is outside the service area. Dispatch uses your last known position.",
  }[state];
  return (
    <p className={cx("flex items-center gap-2 text-xs", state === "ok" ? "text-brand-ink" : state === "idle" ? "text-muted" : "text-danger")}>
      <span className={cx("size-1.5 rounded-full", state === "ok" ? "bg-brand" : state === "idle" ? "bg-muted" : "bg-danger")} />
      {text}
    </p>
  );
}

export function JobActions({
  orderId,
  status,
  cashDue,
  navigateTo,
}: {
  orderId: number;
  status: OrderStatus;
  cashDue: number | null;
  navigateTo: { lat: number; lng: number };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [cash, setCash] = useState(false);

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Something went wrong");
      else if (after) after();
      else router.refresh();
    });

  const nav = `https://www.google.com/maps/dir/?api=1&destination=${navigateTo.lat},${navigateTo.lng}&travelmode=driving`;

  return (
    <div className="space-y-3">
      {status === "assigned" && (
        <div className="grid grid-cols-[1fr_2fr] gap-2">
          <Button variant="secondary" size="lg" disabled={pending} onClick={() => act(() => declineJob(orderId), () => router.push("/rider"))}>
            Decline
          </Button>
          <Button size="lg" disabled={pending} onClick={() => act(() => acceptJob(orderId))}>
            Accept job
          </Button>
        </div>
      )}

      {(status === "en_route_pickup" || status === "picked_up") && (
        <a href={nav} target="_blank" rel="noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-xl border border-line-strong bg-card font-medium">
          <Navigation className="size-4" /> Navigate to {status === "picked_up" ? "drop-off" : "pickup"}
        </a>
      )}

      {status === "en_route_pickup" && (
        <Button size="lg" className="w-full" disabled={pending} onClick={() => act(() => markPickedUp(orderId))}>
          <PackageCheck className="size-5" /> I&apos;ve picked up the package
        </Button>
      )}

      {status === "picked_up" && (
        <form
          className="space-y-3 rounded-2xl border border-line bg-card p-4"
          onSubmit={(e) => {
            e.preventDefault();
            act(() => completeDelivery(orderId, code, cash), () => router.push("/rider?delivered=1"));
          }}
        >
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium">Delivery code from recipient</span>
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="4-digit code"
              className="h-14 text-center font-mono text-2xl tracking-[0.4em]"
            />
          </label>
          {cashDue != null && (
            <label className="flex items-center gap-3 rounded-xl bg-sun-soft px-3 py-3 text-sm">
              <input type="checkbox" checked={cash} onChange={(e) => setCash(e.target.checked)} className="size-5 accent-[var(--color-brand)]" />
              I collected <strong className="tabular">{formatBirr(cashDue)}</strong> in cash
            </label>
          )}
          <Button size="lg" type="submit" className="w-full" disabled={pending || code.length !== 4 || (cashDue != null && !cash)}>
            Complete delivery
          </Button>
        </form>
      )}

      {error && <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
    </div>
  );
}

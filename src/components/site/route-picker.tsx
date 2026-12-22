"use client";

import { ArrowRight, Clock, Home, LoaderCircle, LocateFixed, MapPin, Search, Star, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CenterPinMap } from "@/components/map";
import { Button, cx, Input } from "@/components/ui";
import { inServiceArea, nearestArea } from "@/lib/geo";
import type { Dict } from "@/lib/i18n";

export interface Spot {
  lat: number;
  lng: number;
  label: string;
  context: string;
  details: string;
}
export const emptySpot = (): Spot => ({ lat: 0, lng: 0, label: "", context: "", details: "" });
export const isSet = (s: Spot) => s.lat !== 0;

export interface SavedPlace {
  name: string;
  context: string;
  lat: number;
  lng: number;
  details: string;
  /** "home", "work" or a free label for saved places; undefined for recents. */
  tag?: string;
}

interface Suggestion {
  id: string;
  name: string;
  context: string;
  lat: number;
  lng: number;
}

type Which = "pickup" | "dropoff";
const RECENTS_KEY = "tolo.recentPlaces";
// Latest reverse-geocode request; older answers are dropped. One picker is mounted at a time.
let reverseSeq = 0;

export function readRecents(): SavedPlace[] {
  try {
    return (JSON.parse(localStorage.getItem(RECENTS_KEY) ?? "[]") as SavedPlace[]).slice(0, 6);
  } catch {
    return [];
  }
}
export function rememberPlaces(...spots: Spot[]) {
  try {
    const list = readRecents();
    for (const s of spots) {
      if (!isSet(s)) continue;
      const entry: SavedPlace = { name: s.label, context: s.context, lat: s.lat, lng: s.lng, details: s.details };
      const i = list.findIndex((p) => Math.abs(p.lat - s.lat) < 2e-4 && Math.abs(p.lng - s.lng) < 2e-4);
      if (i >= 0) list.splice(i, 1);
      list.unshift(entry);
    }
    localStorage.setItem(RECENTS_KEY, JSON.stringify(list.slice(0, 6)));
  } catch {}
}

export function RoutePicker({
  t,
  pickup,
  dropoff,
  setSpot,
  saved,
  errors,
  onDone,
}: {
  t: Dict;
  pickup: Spot;
  dropoff: Spot;
  setSpot: (which: Which, patch: Partial<Spot>) => void;
  /** Saved places from the customer's account (home, work, …). */
  saved: SavedPlace[];
  errors: Partial<Record<"pickup" | "dropoff" | "pickupDetails" | "dropoffDetails", string>>;
  onDone: () => void;
}) {
  const [active, setActive] = useState<Which>("pickup");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Suggestion[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [moving, setMoving] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // `named` marks a programmatic move whose label we already know, so we don't reverse-geocode it.
  const [focus, setFocus] = useState<{ lat: number; lng: number; seq: number; named: boolean } | null>(null);
  const [recents, setRecents] = useState<SavedPlace[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const spot = active === "pickup" ? pickup : dropoff;
  const other = active === "pickup" ? dropoff : pickup;

  useEffect(() => {
    // Recents live in this browser; read them after mount so server and client markup match.
    const id = requestAnimationFrame(() => setRecents(readRecents()));
    return () => cancelAnimationFrame(id);
  }, []);

  // Search-as-you-type, biased to where the map is looking.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const near = isSet(spot) ? spot : other;
        const qs = new URLSearchParams({ q });
        if (isSet(near)) {
          qs.set("lat", String(near.lat));
          qs.set("lng", String(near.lng));
        }
        const res = await fetch(`/api/places?${qs}`, { signal: ctrl.signal });
        const json = (await res.json()) as { places?: Suggestion[] };
        setResults(json.places ?? []);
      } catch {
        /* aborted */
      } finally {
        if (!ctrl.signal.aborted) setSearching(false);
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  async function describe(which: Which, lat: number, lng: number) {
    const seq = ++reverseSeq;
    setResolving(true);
    try {
      const res = await fetch(`/api/places?lat=${lat}&lng=${lng}`);
      const json = (await res.json()) as { name?: string; context?: string };
      if (seq !== reverseSeq) return;
      setSpot(which, { label: json.name ?? `Near ${nearestArea(lat, lng).en}`, context: json.context ?? "Addis Ababa" });
    } catch {
      if (seq === reverseSeq) setSpot(which, { label: `Near ${nearestArea(lat, lng).en}`, context: "Addis Ababa" });
    } finally {
      if (seq === reverseSeq) setResolving(false);
    }
  }

  function moveTo(which: Which, p: { lat: number; lng: number; label?: string; context?: string; details?: string }) {
    setSpot(which, { lat: p.lat, lng: p.lng, ...(p.label ? { label: p.label, context: p.context ?? "" } : {}), ...(p.details ? { details: p.details } : {}) });
    setFocus((f) => ({ lat: p.lat, lng: p.lng, seq: (f?.seq ?? 0) + 1, named: !!p.label }));
    if (!p.label) describe(which, p.lat, p.lng);
    setSearchOpen(false);
    setQuery("");
    setResults([]);
    setNotice(null);
  }

  function locate(which: Which, silent = false) {
    if (!navigator.geolocation) return !silent && setNotice(t.loc_unavailable);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const { latitude: lat, longitude: lng } = pos.coords;
        if (!inServiceArea(lat, lng)) return !silent && setNotice(t.outside_addis);
        setActive(which);
        moveTo(which, { lat, lng });
      },
      () => {
        setLocating(false);
        if (!silent) setNotice(t.loc_denied);
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  }

  // Locate silently on first load when the browser already allows it, like ride-hailing apps do.
  useEffect(() => {
    if (isSet(pickup) || !navigator.permissions) return;
    navigator.permissions
      .query({ name: "geolocation" })
      .then((s) => {
        if (s.state === "granted") locate("pickup", true);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onCenter(p: { lat: number; lng: number }) {
    // Map pans are clamped to Addis already; this guards against stale tiles at the edge.
    if (!inServiceArea(p.lat, p.lng)) return setNotice(t.outside_addis);
    const prev = active === "pickup" ? pickup : dropoff;
    if (isSet(prev) && Math.abs(prev.lat - p.lat) < 1e-6 && Math.abs(prev.lng - p.lng) < 1e-6) return;
    setSpot(active, { lat: p.lat, lng: p.lng });
    if (focus?.named && Math.abs(focus.lat - p.lat) < 1e-5 && Math.abs(focus.lng - p.lng) < 1e-5) return;
    describe(active, p.lat, p.lng);
  }

  function edit(which: Which) {
    setActive(which);
    const s = which === "pickup" ? pickup : dropoff;
    if (isSet(s)) setFocus((f) => ({ lat: s.lat, lng: s.lng, seq: (f?.seq ?? 0) + 1, named: true }));
    setSearchOpen(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  function confirm() {
    if (!isSet(spot)) return;
    if (active === "pickup" && !isSet(dropoff)) {
      edit("dropoff");
      return;
    }
    if (active === "pickup" || isSet(pickup)) onDone();
    else edit("pickup");
  }

  const shortcuts = [...saved, ...recents.filter((r) => !saved.some((s) => Math.abs(s.lat - r.lat) < 2e-4 && Math.abs(s.lng - r.lng) < 2e-4))].slice(0, 6);
  const letter = active === "pickup" ? "A" : "B";

  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-card shadow-[0_1px_0_rgba(0,0,0,.03),0_12px_40px_-20px_rgba(0,0,0,.25)]">
      <div className="grid md:h-[640px] md:grid-cols-[380px_1fr]">
        {/* Address panel */}
        <div className="relative z-10 flex min-h-0 flex-col border-b border-line md:border-b-0 md:border-r">
          <div className="p-4 sm:p-5">
            <h2 className="text-lg font-semibold tracking-tight">{t.where_title}</h2>
            <p className="mt-0.5 text-sm text-muted">{t.where_sub}</p>

            <div className="relative mt-4 rounded-2xl bg-paper p-1.5">
              <span className="absolute left-[27px] top-[38px] bottom-[38px] w-px border-l-2 border-dotted border-line-strong" aria-hidden />
              {(["pickup", "dropoff"] as const).map((which) => {
                const s = which === "pickup" ? pickup : dropoff;
                const isActive = active === which;
                const err = errors[which];
                return (
                  <button
                    key={which}
                    type="button"
                    onClick={() => edit(which)}
                    className={cx(
                      "relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition",
                      isActive ? "bg-card shadow-sm ring-1 ring-line" : "hover:bg-black/[.03]",
                    )}
                  >
                    <span className={cx("grid size-6 shrink-0 place-items-center text-[11px] font-bold text-white", which === "pickup" ? "rounded-full bg-brand" : "rounded-md bg-ink")}>
                      {which === "pickup" ? "A" : "B"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] font-medium uppercase tracking-wide text-muted">{which === "pickup" ? t.pickup : t.dropoff}</span>
                      <span className={cx("block truncate text-[15px]", isSet(s) ? "font-medium" : err ? "text-danger" : "text-muted")}>
                        {isSet(s) ? s.label || "…" : err ?? (which === "pickup" ? t.pickup_ph : t.dropoff_ph)}
                      </span>
                    </span>
                    {isActive && resolving && <LoaderCircle className="size-4 animate-spin text-muted" />}
                  </button>
                );
              })}
            </div>
          </div>

          {searchOpen ? (
            <div className="flex min-h-0 flex-1 flex-col border-t border-line">
              <div className="flex items-center gap-2 px-4 py-3 sm:px-5">
                <Search className="size-4 shrink-0 text-muted" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (e.target.value.trim().length < 2) setResults([]);
                  }}
                  placeholder={active === "pickup" ? t.search_pickup : t.search_dropoff}
                  className="h-9 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
                  autoComplete="off"
                />
                {searching && <LoaderCircle className="size-4 animate-spin text-muted" />}
                <button type="button" onClick={() => setSearchOpen(false)} className="grid size-8 place-items-center rounded-full text-muted hover:bg-black/5" aria-label="Close search">
                  <X className="size-4" />
                </button>
              </div>
              <ul className="max-h-[340px] overflow-y-auto pb-2 md:max-h-none md:min-h-0 md:flex-1">
                <li>
                  <SuggestionRow icon={<LocateFixed className="size-4" />} tone="brand" title={locating ? t.locating : t.use_location} sub={t.use_location_sub} onClick={() => locate(active)} />
                </li>
                {query.trim().length >= 2
                  ? results.map((r) => (
                      <li key={r.id}>
                        <SuggestionRow icon={<MapPin className="size-4" />} title={r.name} sub={r.context} onClick={() => moveTo(active, { lat: r.lat, lng: r.lng, label: r.name, context: r.context })} />
                      </li>
                    ))
                  : shortcuts.map((p, i) => (
                      <li key={`${p.lat}-${i}`}>
                        <SuggestionRow
                          icon={p.tag === "home" ? <Home className="size-4" /> : p.tag ? <Star className="size-4" /> : <Clock className="size-4" />}
                          title={p.tag ? `${p.tag[0].toUpperCase()}${p.tag.slice(1)}` : p.name}
                          sub={p.tag ? p.name : p.context}
                          onClick={() => moveTo(active, p)}
                        />
                      </li>
                    ))}
                {query.trim().length >= 2 && !searching && results.length === 0 && <li className="px-5 py-6 text-center text-sm text-muted">{t.no_places}</li>}
                <li>
                  <SuggestionRow icon={<MapPin className="size-4" />} title={t.pick_on_map} sub={t.pick_on_map_sub} onClick={() => setSearchOpen(false)} />
                </li>
              </ul>
            </div>
          ) : (
            <div className="flex flex-1 flex-col gap-4 border-t border-line p-4 sm:p-5">
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-medium text-ink-2">
                  {active === "pickup" ? t.pickup : t.dropoff} · {t.landmark}
                </span>
                <Input
                  value={spot.details}
                  onChange={(e) => setSpot(active, { details: e.target.value })}
                  placeholder={t.landmark_ph}
                  maxLength={200}
                  className={cx(errors[active === "pickup" ? "pickupDetails" : "dropoffDetails"] && "border-danger")}
                />
                <span className="mt-1 block text-xs text-muted">{t.landmark_hint}</span>
              </label>
              <div className="mt-auto hidden md:block">
                <Button className="w-full" onClick={confirm} disabled={!isSet(spot) || moving}>
                  {active === "pickup" ? (isSet(dropoff) ? t.continue : t.confirm_pickup) : t.confirm_dropoff} <ArrowRight className="size-4" />
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Map */}
        <CenterPinMap
          active={active}
          pickup={isSet(pickup) ? pickup : null}
          dropoff={isSet(dropoff) ? dropoff : null}
          focus={focus}
          onCenter={onCenter}
          onMoving={setMoving}
          className="h-[58vh] min-h-[360px] md:h-full"
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[600] flex justify-center p-3">
            <div className="pointer-events-auto flex max-w-[92%] items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm text-white shadow-lg">
              <span className={cx("grid size-5 place-items-center text-[10px] font-bold", active === "pickup" ? "rounded-full bg-brand" : "rounded bg-white text-ink")}>{letter}</span>
              <span className="truncate">{moving ? t.release_pin : isSet(spot) ? spot.label || "…" : t.move_map}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => locate(active)}
            className="absolute bottom-24 right-3 z-[600] grid size-11 place-items-center rounded-full bg-card text-ink shadow-lg ring-1 ring-line hover:bg-paper"
            aria-label={t.use_location}
          >
            {locating ? <LoaderCircle className="size-5 animate-spin" /> : <LocateFixed className="size-5" />}
          </button>
          {notice && (
            <div className="absolute inset-x-3 bottom-3 z-[600] rounded-xl bg-danger px-4 py-2.5 text-sm text-white shadow-lg md:left-auto md:right-16 md:max-w-sm">{notice}</div>
          )}
          <div className="absolute inset-x-3 bottom-3 z-[550] md:hidden">
            <Button className="w-full shadow-lg" onClick={confirm} disabled={!isSet(spot) || moving}>
              {active === "pickup" ? (isSet(dropoff) ? t.continue : t.confirm_pickup) : t.confirm_dropoff} <ArrowRight className="size-4" />
            </Button>
          </div>
          <div className="pointer-events-none absolute bottom-2 left-3 z-[550] hidden rounded-full bg-card/90 px-3 py-1 text-[11px] text-muted shadow md:block">{t.addis_only}</div>
        </CenterPinMap>
      </div>
    </div>
  );
}

function SuggestionRow({ icon, title, sub, onClick, tone }: { icon: React.ReactNode; title: string; sub?: string; onClick: () => void; tone?: "brand" }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-paper sm:px-5">
      <span className={cx("grid size-9 shrink-0 place-items-center rounded-full", tone === "brand" ? "bg-brand-soft text-brand" : "bg-paper text-ink-2")}>{icon}</span>
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-medium">{title}</span>
        {sub && <span className="block truncate text-xs text-muted">{sub}</span>}
      </span>
    </button>
  );
}

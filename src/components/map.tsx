"use client";

import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";
import { useEffect, useRef } from "react";
import { cx } from "@/components/ui";
import { ADDIS_CENTER } from "@/lib/geo";
import type { DriverStatus, VehicleClass } from "@/lib/types";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  kind: "pickup" | "dropoff" | "driver";
  label?: string;
  vehicleClass?: VehicleClass;
  driverStatus?: DriverStatus;
  highlight?: boolean;
}

export interface MapRoute {
  id: string;
  from: [number, number];
  to: [number, number];
  dashed?: boolean;
  color?: string;
}

// OpenStreetMap's public tiles are fine for development and low traffic. For
// production point NEXT_PUBLIC_MAP_TILE_URL at a tile provider you have a plan with.
const TILE_URL = process.env.NEXT_PUBLIC_MAP_TILE_URL ?? "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION =
  process.env.NEXT_PUBLIC_MAP_ATTRIBUTION ?? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const CLASS_GLYPH: Record<VehicleClass, string> = { bicycle: "B", motorbike: "M", car: "C", truck: "T" };
const STATUS_COLOR: Record<DriverStatus, string> = { available: "#0d6e4f", busy: "#1d5fbf", offline: "#9a9ca1" };

function markerHtml(m: MapMarker) {
  if (m.kind === "pickup" || m.kind === "dropoff") {
    const bg = m.kind === "pickup" ? "#0d6e4f" : "#14161a";
    const letter = m.kind === "pickup" ? "A" : "B";
    return `<div style="position:relative;width:28px;height:36px">
      <svg width="28" height="36" viewBox="0 0 28 36"><path d="M14 35s12-11.2 12-21A12 12 0 0 0 2 14c0 9.8 12 21 12 21z" fill="${bg}" stroke="#fff" stroke-width="2"/></svg>
      <span style="position:absolute;inset:0 0 8px 0;display:grid;place-items:center;color:#fff;font:600 12px/1 system-ui">${letter}</span></div>`;
  }
  const color = STATUS_COLOR[m.driverStatus ?? "available"];
  const ring = m.highlight ? `<span class="tolo-pulse" style="position:absolute;inset:-6px;border-radius:999px;background:${color}"></span>` : "";
  return `<div style="position:relative;width:26px;height:26px">${ring}
    <span style="position:absolute;inset:0;border-radius:999px;background:#fff;border:3px solid ${color};box-shadow:0 2px 6px rgba(0,0,0,.25);display:grid;place-items:center;color:${color};font:700 11px/1 system-ui">${CLASS_GLYPH[m.vehicleClass ?? "motorbike"]}</span></div>`;
}

function iconFor(L: typeof Leaflet, m: MapMarker) {
  const isPin = m.kind !== "driver";
  return L.divIcon({
    className: "tolo-marker",
    html: markerHtml(m),
    iconSize: isPin ? [28, 36] : [26, 26],
    iconAnchor: isPin ? [14, 35] : [13, 13],
  });
}

export function LiveMap({
  markers,
  routes = [],
  className,
  onMarkerClick,
  zoom = 12,
}: {
  markers: MapMarker[];
  routes?: MapRoute[];
  className?: string;
  onMarkerClick?: (id: string) => void;
  zoom?: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const state = useRef<{ L?: typeof Leaflet; map?: Leaflet.Map; layer?: Leaflet.LayerGroup; fittedKey?: string; userMoved?: boolean }>({});
  const clickRef = useRef(onMarkerClick);
  useEffect(() => {
    clickRef.current = onMarkerClick;
  });

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | undefined;
    (async () => {
      const L = await import("leaflet");
      if (cancelled || !el.current || state.current.map) return;
      const map = L.map(el.current, { zoomControl: true, attributionControl: true }).setView(ADDIS_CENTER, zoom);
      L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map);
      state.current = { L, map, layer: L.layerGroup().addTo(map) };
      map.on("dragstart", () => (state.current.userMoved = true));
      // Containers can change size after mount (streaming, sidebars, tabs): re-measure, and re-fit until the user pans.
      observer = new ResizeObserver(() => {
        map.invalidateSize();
        if (!state.current.userMoved) {
          state.current.fittedKey = undefined;
          draw();
        }
      });
      observer.observe(el.current);
      draw();
    })();
    return () => {
      cancelled = true;
      observer?.disconnect();
      state.current.map?.remove();
      state.current = {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function draw() {
    const { L, map, layer } = state.current;
    if (!L || !map || !layer) return;
    layer.clearLayers();
    for (const r of routes) {
      L.polyline([r.from, r.to], { color: r.color ?? "#14161a", weight: 3, opacity: 0.7, dashArray: r.dashed ? "6 8" : undefined }).addTo(layer);
    }
    for (const m of markers) {
      const mk = L.marker([m.lat, m.lng], { icon: iconFor(L, m), zIndexOffset: m.kind === "driver" ? 500 : 0 }).addTo(layer);
      if (m.label) mk.bindTooltip(m.label, { className: "tolo-tip", direction: "top", offset: [0, m.kind === "driver" ? -14 : -34] });
      mk.on("click", () => clickRef.current?.(m.id));
    }
    // Fit only when the set of things on the map changes, so live updates don't fight the user's panning.
    const key = markers.map((m) => m.id).sort().join("|");
    if (markers.length && key !== state.current.fittedKey) {
      state.current.fittedKey = key;
      if (markers.length === 1) map.setView([markers[0].lat, markers[0].lng], 14);
      else map.fitBounds(L.latLngBounds(markers.map((m) => [m.lat, m.lng] as [number, number])), { padding: [40, 40], maxZoom: 15 });
    }
  }

  useEffect(draw);

  return <div ref={el} className={className} />;
}

export function PinPicker({
  value,
  kind,
  onChange,
  className,
}: {
  value: { lat: number; lng: number };
  kind: "pickup" | "dropoff";
  onChange: (p: { lat: number; lng: number }) => void;
  className?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const state = useRef<{ map?: Leaflet.Map; marker?: Leaflet.Marker }>({});
  const changeRef = useRef(onChange);
  useEffect(() => {
    changeRef.current = onChange;
  });

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | undefined;
    (async () => {
      const L = await import("leaflet");
      if (cancelled || !el.current || state.current.map) return;
      const map = L.map(el.current, { zoomControl: true }).setView([value.lat, value.lng], 15);
      L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map);
      const marker = L.marker([value.lat, value.lng], { draggable: true, icon: iconFor(L, { id: kind, kind, lat: value.lat, lng: value.lng }) }).addTo(map);
      marker.on("dragend", () => {
        const p = marker.getLatLng();
        changeRef.current({ lat: p.lat, lng: p.lng });
      });
      map.on("click", (e: Leaflet.LeafletMouseEvent) => {
        marker.setLatLng(e.latlng);
        changeRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
      });
      state.current = { map, marker };
      observer = new ResizeObserver(() => map.invalidateSize());
      observer.observe(el.current);
    })();
    return () => {
      cancelled = true;
      observer?.disconnect();
      state.current.map?.remove();
      state.current = {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const { map, marker } = state.current;
    if (!map || !marker) return;
    const cur = marker.getLatLng();
    if (Math.abs(cur.lat - value.lat) > 1e-6 || Math.abs(cur.lng - value.lng) > 1e-6) {
      marker.setLatLng([value.lat, value.lng]);
      map.setView([value.lat, value.lng], Math.max(map.getZoom(), 15));
    }
  }, [value.lat, value.lng]);

  return <div ref={el} className={className} />;
}

/**
 * Ride-hailing style picker: the pin stays in the middle and the map moves under it.
 * The map can't be panned outside the Addis service area.
 */
export function CenterPinMap({
  active,
  pickup,
  dropoff,
  focus,
  onCenter,
  onMoving,
  className,
  children,
}: {
  active: "pickup" | "dropoff";
  pickup: { lat: number; lng: number } | null;
  dropoff: { lat: number; lng: number } | null;
  /** Change `seq` to move the map programmatically (search result, GPS). */
  focus: { lat: number; lng: number; seq: number } | null;
  onCenter: (p: { lat: number; lng: number }) => void;
  onMoving?: (moving: boolean) => void;
  className?: string;
  children?: React.ReactNode;
}) {
  const el = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const state = useRef<{ L?: typeof Leaflet; map?: Leaflet.Map; layer?: Leaflet.LayerGroup; intent?: boolean }>({});
  const cb = useRef({ onCenter, onMoving });
  useEffect(() => {
    cb.current = { onCenter, onMoving };
  });

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | undefined;
    (async () => {
      const L = await import("leaflet");
      const { SERVICE_BOUNDS } = await import("@/lib/geo");
      if (cancelled || !el.current || state.current.map) return;
      const bounds = L.latLngBounds([SERVICE_BOUNDS.minLat, SERVICE_BOUNDS.minLng], [SERVICE_BOUNDS.maxLat, SERVICE_BOUNDS.maxLng]);
      const start = focus ?? (active === "pickup" ? pickup : dropoff) ?? { lat: ADDIS_CENTER[0], lng: ADDIS_CENTER[1] };
      const map = L.map(el.current, { zoomControl: false, maxBounds: bounds, maxBoundsViscosity: 1, minZoom: 11 }).setView([start.lat, start.lng], 16);
      L.control.zoom({ position: "bottomright" }).addTo(map);
      L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19, bounds }).addTo(map);
      state.current = { L, map, layer: L.layerGroup().addTo(map) };
      // Only drags and programmatic moves set a spot; resizes and stray zooms don't.
      map.on("dragstart", () => (state.current.intent = true));
      map.on("movestart", () => {
        pinRef.current?.classList.add("is-lifted");
        cb.current.onMoving?.(true);
      });
      map.on("moveend", () => {
        pinRef.current?.classList.remove("is-lifted");
        const c = map.getCenter();
        cb.current.onMoving?.(false);
        if (!state.current.intent) return;
        state.current.intent = false;
        cb.current.onCenter({ lat: c.lat, lng: c.lng });
      });
      observer = new ResizeObserver(() => map.invalidateSize());
      observer.observe(el.current);
      drawOthers();
    })();
    return () => {
      cancelled = true;
      observer?.disconnect();
      state.current.map?.remove();
      state.current = {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function drawOthers() {
    const { L, layer } = state.current;
    if (!L || !layer) return;
    layer.clearLayers();
    // The spot being edited is the centre pin; show the other end as a normal marker plus a dashed line.
    const other = active === "pickup" ? dropoff : pickup;
    const otherKind = active === "pickup" ? "dropoff" : "pickup";
    if (other) {
      L.marker([other.lat, other.lng], { icon: iconFor(L, { id: otherKind, kind: otherKind, lat: other.lat, lng: other.lng }), interactive: false }).addTo(layer);
    }
  }
  useEffect(drawOthers);

  useEffect(() => {
    const { map } = state.current;
    if (!map || !focus) return;
    const c = map.getCenter();
    if (Math.abs(c.lat - focus.lat) < 1e-6 && Math.abs(c.lng - focus.lng) < 1e-6) {
      cb.current.onCenter({ lat: focus.lat, lng: focus.lng });
      return;
    }
    state.current.intent = true;
    map.flyTo([focus.lat, focus.lng], Math.max(map.getZoom(), 16), { duration: 0.6 });
  }, [focus?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={cx("relative isolate overflow-hidden", className)}>
      <div ref={el} className="absolute inset-0 z-0" />
      <div ref={pinRef} className="tolo-center-pin pointer-events-none absolute left-1/2 top-1/2 z-[500]" aria-hidden>
        <div className="tolo-center-pin__body">{markerHtmlNode(active)}</div>
        <span className="tolo-center-pin__shadow" />
      </div>
      {children}
    </div>
  );
}

function markerHtmlNode(kind: "pickup" | "dropoff") {
  const bg = kind === "pickup" ? "#0d6e4f" : "#14161a";
  return (
    <svg width="40" height="52" viewBox="0 0 28 36" style={{ filter: "drop-shadow(0 4px 6px rgba(0,0,0,.25))" }}>
      <path d="M14 35s12-11.2 12-21A12 12 0 0 0 2 14c0 9.8 12 21 12 21z" fill={bg} stroke="#fff" strokeWidth="2" />
      <circle cx="14" cy="14" r="4.5" fill="#fff" />
    </svg>
  );
}

import * as Location from "expo-location";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "./api";
import type { Driver, RiderJob } from "./types";

interface RiderState {
  driver: Driver | null;
  today: { deliveries: number; earnings: number };
  active: RiderJob[];
  done: RiderJob[];
  position: { lat: number; lng: number } | null;
  refresh: () => Promise<void>;
  setOnline: (online: boolean) => Promise<void>;
}
const Ctx = createContext<RiderState | null>(null);
export const useRider = () => useContext(Ctx)!;

export function RiderProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [driver, setDriver] = useState<Driver | null>(null);
  const [today, setToday] = useState({ deliveries: 0, earnings: 0 });
  const [jobs, setJobs] = useState<{ active: RiderJob[]; done: RiderJob[] }>({ active: [], done: [] });
  const [position, setPosition] = useState<{ lat: number; lng: number } | null>(null);
  const lastSent = useRef(0);

  const refresh = useCallback(async () => {
    const [me, j] = await Promise.all([api<{ driver: Driver; today: typeof today }>("/rider/me"), api<{ active: RiderJob[]; done: RiderJob[] }>("/rider/jobs")]);
    setDriver(me.driver);
    setToday(me.today);
    setJobs(j);
  }, []);

  const setOnline = useCallback(
    async (online: boolean) => {
      if (online) {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== "granted") throw new Error("Allow location so dispatch can send you nearby jobs.");
      }
      const r = await api<{ driver: Driver }>("/rider/online", { body: { online } });
      setDriver(r.driver);
      await refresh();
    },
    [refresh],
  );

  // Poll for new jobs.
  useEffect(() => {
    if (!enabled) return;
    refresh().catch(() => {});
    const t = setInterval(() => refresh().catch(() => {}), 8000);
    return () => clearInterval(t);
  }, [enabled, refresh]);

  // Share GPS with dispatch while online.
  const online = driver && driver.status !== "offline";
  useEffect(() => {
    if (!online) return;
    let sub: Location.LocationSubscription | null = null;
    Location.watchPositionAsync({ accuracy: Location.Accuracy.High, distanceInterval: 15, timeInterval: 10_000 }, (loc) => {
      const p = { lat: loc.coords.latitude, lng: loc.coords.longitude };
      setPosition(p);
      if (Date.now() - lastSent.current > 10_000) {
        lastSent.current = Date.now();
        api("/rider/location", { body: p }).catch(() => {});
      }
    }).then((s) => (sub = s));
    return () => sub?.remove();
  }, [online]);

  return <Ctx.Provider value={{ driver, today, active: jobs.active, done: jobs.done, position, refresh, setOnline }}>{children}</Ctx.Provider>;
}

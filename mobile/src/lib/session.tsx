import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, loadApiConfig, setToken, setUnauthorizedHandler } from "./api";

type Mode = "customer" | "rider";
interface SessionState {
  ready: boolean;
  mode: Mode | null;
  signIn: (token: string, mode: Mode) => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode | null>(null);

  useEffect(() => {
    loadApiConfig().then(({ token, mode }) => {
      setMode(token ? (mode ?? "customer") : null);
      setReady(true);
    });
  }, []);

  const signOut = useCallback(async () => {
    await api("/logout", { method: "POST" }).catch(() => {});
    await setToken(null, null);
    setMode(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setToken(null, null);
      setMode(null);
    });
  }, []);

  const value = useMemo<SessionState>(
    () => ({
      ready,
      mode,
      signIn: async (token, m) => {
        await setToken(token, m);
        setMode(m);
      },
      signOut,
    }),
    [ready, mode, signOut],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession outside provider");
  return v;
}

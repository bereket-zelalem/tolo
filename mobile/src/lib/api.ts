import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";

const DEFAULT_BASE = (Constants.expoConfig?.extra as { apiBase?: string } | undefined)?.apiBase ?? "http://localhost:3000";
let base = DEFAULT_BASE;
let token: string | null = null;

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function loadApiConfig() {
  base = (await SecureStore.getItemAsync("apiBase")) || DEFAULT_BASE;
  token = await SecureStore.getItemAsync("token");
  return { base, token, mode: (await SecureStore.getItemAsync("mode")) as "customer" | "rider" | null };
}

export function apiBase() {
  return base;
}

export async function setApiBase(url: string) {
  base = url.replace(/\/+$/, "") || DEFAULT_BASE;
  await SecureStore.setItemAsync("apiBase", base);
}

export async function setToken(t: string | null, mode: "customer" | "rider" | null) {
  token = t;
  if (t) {
    await SecureStore.setItemAsync("token", t);
    await SecureStore.setItemAsync("mode", mode ?? "customer");
  } else {
    await SecureStore.deleteItemAsync("token");
    await SecureStore.deleteItemAsync("mode");
  }
}

let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown; raw?: boolean } = {}): Promise<T> {
  const url = path.startsWith("http") ? path : `${base}${path.startsWith("/api") ? path : `/api/v1${path}`}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: opts.method ?? (opts.body ? "POST" : "GET"),
      headers: {
        Accept: "application/json",
        ...(opts.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, `Can't reach Tolo at ${base}. Check your connection.`);
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized?.();
    throw new ApiError(res.status, data.error ?? `Request failed (${res.status})`);
  }
  return data;
}

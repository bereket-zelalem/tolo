import * as Location from "expo-location";
import { api } from "./api";
import { inServiceArea } from "./format";

export async function currentPosition(): Promise<{ lat: number; lng: number } | { error: string }> {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (perm.status !== "granted") return { error: "Allow location access to use your current position." };
  try {
    // A recent fix is instant; only wait for a fresh one when there is none.
    const pos =
      (await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000, requiredAccuracy: 200 })) ??
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    const { latitude: lat, longitude: lng } = pos.coords;
    if (!inServiceArea(lat, lng)) return { error: "Tolo delivers within Addis Ababa only." };
    return { lat, lng };
  } catch {
    return { error: "We couldn't get your location." };
  }
}

export async function describe(lat: number, lng: number): Promise<{ name: string; context: string }> {
  try {
    return await api<{ name: string; context: string }>(`/api/places?lat=${lat}&lng=${lng}`);
  } catch {
    return { name: "Pinned location", context: "Addis Ababa" };
  }
}

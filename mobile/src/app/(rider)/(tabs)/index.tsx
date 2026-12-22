import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Alert, Linking, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MapView, type MapMarker } from "@/components/map-view";
import { Button, ErrorText, Tap } from "@/components/ui";
import { api } from "@/lib/api";
import { birr, km, VEHICLE_LABEL } from "@/lib/format";
import { useTabSpace } from "@/components/tabs";
import { colors, shadow } from "@/lib/theme";
import { useRider } from "@/lib/rider";
import type { RiderJob } from "@/lib/types";

function navigate(lat: number, lng: number) {
  Linking.openURL(`google.navigation:q=${lat},${lng}`).catch(() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`));
}

export default function RiderHome() {
  const { driver, active, today, position, setOnline, refresh } = useRider();
  const insets = useSafeAreaInsets();
  const tabSpace = useTabSpace();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const online = !!driver && driver.status !== "offline";

  const offer = active.find((j) => j.status === "assigned");
  const current = active.find((j) => j.status !== "assigned");

  const markers: MapMarker[] = [];
  const me = position ?? (driver?.lat && driver.lng ? { lat: driver.lat, lng: driver.lng } : null);
  if (me) markers.push({ id: "me", kind: "driver", ...me });
  const focus = offer ?? current;
  if (focus) {
    markers.push({ id: "a", kind: "pickup", lat: focus.pickup.lat, lng: focus.pickup.lng });
    markers.push({ id: "b", kind: "dropoff", lat: focus.dropoff.lat, lng: focus.dropoff.lng });
  }

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const respond = (job: RiderJob, action: "accept" | "decline") => run(action, () => api(`/rider/jobs/${job.id}/${action}`, { method: "POST", body: {} }));

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <MapView markers={markers} line={!!focus} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />

      {/* Top bar: status and today's fares */}
      <View style={{ position: "absolute", top: insets.top + 8, left: 16, right: 16, flexDirection: "row", alignItems: "center", gap: 10 }} pointerEvents="box-none">
        <Tap onPress={() => router.push("/(rider)/(tabs)/profile")} style={roundBtn}>
          <Text style={{ fontWeight: "800", fontSize: 17, color: colors.brand }}>{driver?.name?.[0] ?? "?"}</Text>
        </Tap>
        <Tap onPress={() => router.push("/(rider)/(tabs)/earnings")} style={{ flex: 1, alignItems: "center" }}>
          <View style={{ backgroundColor: colors.ink, borderRadius: 26, height: 52, paddingHorizontal: 22, alignItems: "center", justifyContent: "center", ...shadow }}>
            <Text style={{ color: "#fff", fontWeight: "800", fontSize: 19 }}>{birr(today.earnings)}</Text>
          </View>
        </Tap>
        <View style={[roundBtn, { backgroundColor: online ? colors.brand : "#fff" }]}>
          <Ionicons name={online ? "radio" : "moon"} size={22} color={online ? "#fff" : colors.ink} />
        </View>
      </View>

      {/* Bottom sheet */}
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.paper, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingTop: 10, paddingBottom: tabSpace, ...shadow, shadowOpacity: 0.2 }}>
        <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong, alignSelf: "center", marginBottom: 12 }} />
        <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 14 }}>
          <ErrorText>{error}</ErrorText>

          {offer ? (
            <View style={{ gap: 14 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <View style={{ backgroundColor: colors.sun, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }}>
                  <Text style={{ fontWeight: "800", fontSize: 13 }}>NEW JOB</Text>
                </View>
                <Text style={{ color: colors.muted, fontWeight: "600" }}>{VEHICLE_LABEL[offer.vehicleClass]} · {km(offer.distanceKm)}</Text>
              </View>
              <Text style={{ fontSize: 40, fontWeight: "800", letterSpacing: -1 }}>{birr(offer.price)}</Text>
              <Stops job={offer} />
              <Text style={{ color: colors.ink2 }}>
                {offer.itemDescription}
                {offer.fragile ? " · fragile" : ""}
                {offer.helpers ? ` · ${offer.helpers} loaders` : ""}
                {offer.collectCash ? " · collect cash" : ""}
              </Text>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Button
                  title="Decline"
                  variant="secondary"
                  style={{ flex: 1, height: 62 }}
                  loading={busy === "decline"}
                  onPress={() => Alert.alert("Decline this job?", "Dispatch will offer it to another rider.", [{ text: "Keep" }, { text: "Decline", style: "destructive", onPress: () => respond(offer, "decline") }])}
                />
                <Button title="Accept" style={{ flex: 2, height: 62 }} loading={busy === "accept"} onPress={() => respond(offer, "accept")} />
              </View>
            </View>
          ) : current ? (
            <View style={{ gap: 14 }}>
              <Text style={{ fontSize: 13, fontWeight: "800", color: colors.muted }}>{current.status === "picked_up" ? "DELIVER TO" : "PICK UP FROM"}</Text>
              <Text style={{ fontSize: 24, fontWeight: "800", letterSpacing: -0.5 }}>{(current.status === "picked_up" ? current.dropoff : current.pickup).label}</Text>
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Button
                  title="Navigate"
                  icon="navigate"
                  variant="dark"
                  style={{ flex: 1, height: 62 }}
                  onPress={() => {
                    const t = current.status === "picked_up" ? current.dropoff : current.pickup;
                    navigate(t.lat, t.lng);
                  }}
                />
                <Button title="Open job" icon="arrow-forward" style={{ flex: 1, height: 62 }} onPress={() => router.push(`/(rider)/job/${current.id}`)} />
              </View>
            </View>
          ) : (
            <View style={{ gap: 6 }}>
              <Text style={{ fontSize: 24, fontWeight: "800", letterSpacing: -0.5 }}>{online ? "Finding jobs near you" : "You're offline"}</Text>
              <Text style={{ color: colors.muted, fontSize: 15 }}>
                {online ? "Keep the app open. New jobs show up here." : `${today.deliveries} deliveries today · ${driver ? `${driver.vehicleModel} · ${driver.plate}` : ""}`}
              </Text>
              {online && <ActivityIndicator color={colors.brand} style={{ alignSelf: "flex-start", marginTop: 6 }} />}
            </View>
          )}

          {!offer && !current && (
            <Button
              title={online ? "Go offline" : "Go online"}
              variant={online ? "secondary" : "sun"}
              icon={online ? "moon-outline" : "flash"}
              loading={busy === "online"}
              disabled={!driver}
              style={{ height: 64 }}
              onPress={() => run("online", () => setOnline(!online))}
            />
          )}
          {active.length > 1 && <Text style={{ color: colors.muted, textAlign: "center" }}>{active.length - 1} more job{active.length > 2 ? "s" : ""} queued after this one</Text>}
        </ScrollView>
      </View>
    </View>
  );
}

function Stops({ job }: { job: RiderJob }) {
  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.brand }} />
        <Text numberOfLines={1} style={{ flex: 1, fontWeight: "700", fontSize: 16 }}>{job.pickup.label}</Text>
      </View>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: colors.ink }} />
        <Text numberOfLines={1} style={{ flex: 1, fontWeight: "700", fontSize: 16 }}>{job.dropoff.label}</Text>
      </View>
    </View>
  );
}

const roundBtn = { width: 52, height: 52, borderRadius: 26, backgroundColor: "#fff", alignItems: "center" as const, justifyContent: "center" as const, ...shadow };

import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MapView, type MapMarker } from "@/components/map-view";
import { Card, ErrorText, Muted, StatusPill } from "@/components/ui";
import { birr, km, STATUS_LABEL } from "@/lib/format";
import { colors, shadow } from "@/lib/theme";
import { useRider } from "@/lib/rider";

export default function Jobs() {
  const { driver, active, today, position, setOnline } = useRider();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const online = !!driver && driver.status !== "offline";

  const markers: MapMarker[] = [];
  const me = position ?? (driver?.lat && driver.lng ? { lat: driver.lat, lng: driver.lng } : null);
  if (me) markers.push({ id: "me", kind: "driver", ...me });
  const next = active[0];
  if (next) markers.push({ id: "a", kind: next.status === "picked_up" ? "dropoff" : "pickup", lat: next.status === "picked_up" ? next.dropoff.lat : next.pickup.lat, lng: next.status === "picked_up" ? next.dropoff.lng : next.pickup.lng });

  const toggle = async (v: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await setOnline(v);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ height: "42%" }}>
        <MapView markers={markers} />
        <SafeAreaView edges={["top"]} style={{ position: "absolute", top: 0, left: 16, right: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: online ? colors.brand : colors.ink, borderRadius: 20, padding: 14, ...shadow }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: "#fff", fontWeight: "800", fontSize: 17 }}>{online ? (driver?.status === "busy" ? "On a job" : "Online — waiting for jobs") : "You're offline"}</Text>
              <Text style={{ color: "rgba(255,255,255,.75)", fontSize: 13 }}>{driver ? `${driver.vehicleModel} · ${driver.plate}` : "…"}</Text>
            </View>
            <Switch value={online} disabled={busy || !driver} onValueChange={toggle} trackColor={{ true: colors.sun, false: "#555" }} thumbColor="#fff" />
          </View>
        </SafeAreaView>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 30 }}>
        <ErrorText>{error}</ErrorText>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Card style={{ flex: 1, padding: 12 }}>
            <Muted style={{ fontSize: 12 }}>Today</Muted>
            <Text style={{ fontWeight: "800", fontSize: 18 }}>{today.deliveries} deliveries</Text>
          </Card>
          <Card style={{ flex: 1, padding: 12 }}>
            <Muted style={{ fontSize: 12 }}>Fares today</Muted>
            <Text style={{ fontWeight: "800", fontSize: 18 }}>{birr(today.earnings)}</Text>
          </Card>
        </View>
        <Text style={{ fontWeight: "700", fontSize: 17 }}>Your jobs</Text>
        {active.length === 0 ? (
          <Card style={{ alignItems: "center", gap: 8, paddingVertical: 24 }}>
            <Image source={require("../../../../assets/art/rider-motorbike.webp")} style={{ width: 110, height: 120 }} contentFit="contain" />
            <Text style={{ fontWeight: "700" }}>{online ? "No jobs yet" : "Go online to get jobs"}</Text>
            <Muted style={{ textAlign: "center" }}>{online ? "Dispatch sends you the nearest order. Keep the app open." : "Flip the switch above when you're ready to ride."}</Muted>
          </Card>
        ) : (
          active.map((j) => (
            <Card key={j.id} onPress={() => router.push(`/(rider)/job/${j.id}`)} style={{ gap: 10, borderColor: j.status === "assigned" ? colors.sun : colors.line, borderWidth: j.status === "assigned" ? 2 : 1 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <StatusPill status={j.status} label={j.status === "assigned" ? "New job — tap to accept" : STATUS_LABEL[j.status]} />
                <Text style={{ fontWeight: "800", fontSize: 16 }}>{birr(j.price)}</Text>
              </View>
              <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
                <Ionicons name="ellipse" size={10} color={colors.brand} />
                <Text numberOfLines={1} style={{ flex: 1, fontWeight: "600" }}>{j.pickup.label}</Text>
              </View>
              <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
                <Ionicons name="square" size={10} color={colors.ink} />
                <Text numberOfLines={1} style={{ flex: 1, fontWeight: "600" }}>{j.dropoff.label}</Text>
              </View>
              <Muted style={{ fontSize: 13 }}>
                {j.itemDescription} · {km(j.distanceKm)}
                {j.collectCash ? " · collect cash" : ""}
              </Muted>
            </Card>
          ))
        )}
      </ScrollView>
    </View>
  );
}

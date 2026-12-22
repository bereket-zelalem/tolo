import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Linking, Pressable, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { MapView, type MapMarker } from "@/components/map-view";
import { Button, Card, ErrorText, Muted } from "@/components/ui";
import { api } from "@/lib/api";
import { birr, displayPhone, km, VEHICLE_LABEL } from "@/lib/format";
import { colors, shadow } from "@/lib/theme";
import { useRider } from "@/lib/rider";

function navigate(lat: number, lng: number) {
  Linking.openURL(`google.navigation:q=${lat},${lng}`).catch(() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`));
}

export default function JobScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { active, done, refresh, position } = useRider();
  const job = [...active, ...done].find((j) => String(j.id) === id);
  const [code, setCode] = useState("");
  const [cash, setCash] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const insets = useSafeAreaInsets();

  if (!job)
    return (
      <SafeAreaView style={{ padding: 24, gap: 12 }}>
        <Text style={{ fontWeight: "700", fontSize: 18 }}>This job is no longer assigned to you.</Text>
        <Button title="Back to jobs" onPress={() => router.back()} />
      </SafeAreaView>
    );

  const act = async (action: string, body?: object) => {
    setBusy(true);
    setError(null);
    try {
      await api(`/rider/jobs/${job.id}/${action}`, { method: "POST", body: body ?? {} });
      await refresh();
      if (action === "decline" || action === "deliver") router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const toPickup = ["assigned", "en_route_pickup"].includes(job.status);
  const target = toPickup ? job.pickup : job.dropoff;
  const markers: MapMarker[] = [
    { id: "a", kind: "pickup", lat: job.pickup.lat, lng: job.pickup.lng },
    { id: "b", kind: "dropoff", lat: job.dropoff.lat, lng: job.dropoff.lng },
  ];
  if (position) markers.push({ id: "me", kind: "driver", ...position });

  return (
    <View style={{ flex: 1 }}>
      <View style={{ height: "45%" }}>
        <MapView markers={markers} line />
        <SafeAreaView edges={["top"]} style={{ position: "absolute", top: 0, left: 16 }}>
          <Pressable onPress={() => router.back()} style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", ...shadow }}>
            <Ionicons name="arrow-back" size={22} color={colors.ink} />
          </Pressable>
        </SafeAreaView>
      </View>
      <ScrollView style={{ flex: 1, marginTop: -20, backgroundColor: colors.paper, borderTopLeftRadius: 28, borderTopRightRadius: 28 }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Step n={1} label="Pickup" on={toPickup} done={!toPickup} />
          <View style={{ flex: 1, height: 2, backgroundColor: toPickup ? colors.line : colors.brand }} />
          <Step n={2} label="Drop-off" on={!toPickup} done={job.status === "delivered"} />
          <Text style={{ fontWeight: "800", fontSize: 22, marginLeft: 12 }}>{birr(job.price)}</Text>
        </View>
        <Muted>
          {job.code} · {VEHICLE_LABEL[job.vehicleClass]} · {km(job.distanceKm)}
        </Muted>

        <Card style={{ gap: 6 }}>
          <Text style={{ fontSize: 12, fontWeight: "800", color: colors.muted }}>{toPickup ? "PICK UP FROM" : "DELIVER TO"}</Text>
          <Text style={{ fontWeight: "800", fontSize: 22, letterSpacing: -0.4 }}>{target.label}</Text>
          {!!target.details && <Text style={{ color: colors.ink2, fontSize: 15 }}>{target.details}</Text>}
          <Text style={{ color: colors.muted }}>
            {toPickup ? job.senderName : job.recipientName} · {displayPhone(toPickup ? job.senderPhone : job.recipientPhone)}
          </Text>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 6 }}>
            <Button title="Navigate" icon="navigate" variant="dark" style={{ flex: 1, height: 58 }} onPress={() => navigate(target.lat, target.lng)} />
            <Button title="Call" icon="call" variant="secondary" style={{ flex: 1, height: 58 }} onPress={() => Linking.openURL(`tel:${toPickup ? job.senderPhone : job.recipientPhone}`)} />
          </View>
        </Card>

        <Card style={{ gap: 4 }}>
          <Text style={{ fontWeight: "700" }}>{job.itemDescription}</Text>
          <Muted>
            {job.packageSize} · ~{job.weightKg} kg{job.fragile ? " · FRAGILE" : ""}
            {job.helpers ? ` · ${job.helpers} loaders` : ""}
            {job.floorsPickup || job.floorsDropoff ? ` · floors ${job.floorsPickup}→${job.floorsDropoff}` : ""}
          </Muted>
          {!!job.notes && <Text style={{ color: colors.ink2, marginTop: 4 }}>“{job.notes}”</Text>}
          {job.collectCash && <Text style={{ color: colors.danger, fontWeight: "700", marginTop: 4 }}>Collect {birr(job.price)} in cash</Text>}
        </Card>

        <ErrorText>{error}</ErrorText>

        {job.status === "picked_up" && (
          <Card style={{ gap: 12 }}>
            <Text style={{ fontWeight: "700" }}>Ask the recipient for their 4-digit code</Text>
            <TextInput
              value={code}
              onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 4))}
              keyboardType="number-pad"
              placeholder="• • • •"
              placeholderTextColor={colors.muted}
              style={{ height: 60, borderRadius: 14, borderWidth: 1, borderColor: colors.lineStrong, textAlign: "center", fontSize: 28, fontWeight: "800", letterSpacing: 12, backgroundColor: colors.paper }}
            />
            {job.collectCash && (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text>I collected {birr(job.price)} cash</Text>
                <Switch value={cash} onValueChange={setCash} trackColor={{ true: colors.brand }} />
              </View>
            )}
          </Card>
        )}
      </ScrollView>
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: 16 + insets.bottom, backgroundColor: colors.paper, borderTopWidth: 1, borderColor: colors.line }}>
        {job.status === "assigned" && (
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button
              title="Decline"
              variant="secondary"
              style={{ flex: 1, height: 62 }}
              onPress={() => Alert.alert("Decline this job?", "Dispatch will offer it to another rider.", [{ text: "Keep" }, { text: "Decline", style: "destructive", onPress: () => act("decline") }])}
            />
            <Button title="Accept" style={{ flex: 2, height: 62 }} loading={busy} onPress={() => act("accept")} />
          </View>
        )}
        {job.status === "en_route_pickup" && <Button title="I've picked it up" icon="checkmark" style={{ height: 62 }} loading={busy} onPress={() => act("pickup")} />}
        {job.status === "picked_up" && (
          <Button title="Complete delivery" icon="checkmark-done" style={{ height: 62 }} loading={busy} disabled={code.length < 4 || (job.collectCash && !cash)} onPress={() => act("deliver", { code, cashCollected: cash })} />
        )}
      </View>
    </View>
  );
}

function Step({ n, label, on, done }: { n: number; label: string; on: boolean; done: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: done || on ? colors.brand : colors.line, alignItems: "center", justifyContent: "center" }}>
        {done ? <Ionicons name="checkmark" size={16} color="#fff" /> : <Text style={{ color: on ? "#fff" : colors.muted, fontWeight: "800", fontSize: 13 }}>{n}</Text>}
      </View>
      <Text style={{ fontWeight: on ? "800" : "600", color: on ? colors.ink : colors.muted }}>{label}</Text>
    </View>
  );
}

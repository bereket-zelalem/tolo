import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, H1, H2, Muted, Tap } from "@/components/ui";
import { api } from "@/lib/api";
import { birr, displayPhone } from "@/lib/format";
import { useSession } from "@/lib/session";
import { useTabSpace } from "@/components/tabs";
import { colors, type } from "@/lib/theme";
import type { SavedPlace } from "@/lib/types";

export default function Account() {
  const { signOut } = useSession();
  const [data, setData] = useState<{ customer: { name: string; phone: string }; stats: { orders: number; delivered: number; spent: number }; places: SavedPlace[] } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const tabSpace = useTabSpace();
  const saveName = async () => {
    if (!editing || editing.trim().length < 2) return;
    await api("/me", { method: "PATCH", body: { name: editing } }).catch((e) => Alert.alert((e as Error).message));
    setEditing(null);
    load();
  };
  const load = useCallback(() => {
    api<NonNullable<typeof data>>("/me").then(setData).catch(() => {});
  }, []);
  useFocusEffect(load);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: tabSpace }}>
        <View style={{ backgroundColor: colors.brand, borderRadius: 28, padding: 20, overflow: "hidden", gap: 18 }}>
          <Image source={require("../../../../assets/art/customer.webp")} style={{ position: "absolute", right: -10, top: 6, width: 90, height: 200, opacity: 0.95 }} contentFit="contain" />
          <View style={{ paddingRight: 80, gap: 4 }}>
            <Text style={{ color: "rgba(255,255,255,.75)", fontSize: 13, fontWeight: "700" }}>{data ? displayPhone(data.customer.phone) : ""}</Text>
            {editing !== null ? (
              <TextInput value={editing} onChangeText={setEditing} autoFocus onSubmitEditing={saveName} onBlur={saveName} placeholder="Your name" placeholderTextColor="rgba(255,255,255,.6)" style={{ fontSize: 26, fontWeight: "800", color: "#fff", borderBottomWidth: 2, borderColor: colors.sun, paddingVertical: 2 }} />
            ) : (
              <Tap onPress={() => setEditing(data?.customer.name ?? "")} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={{ color: "#fff", fontSize: 26, fontWeight: "800", letterSpacing: -0.5 }}>{data?.customer.name || "Add your name"}</Text>
                <Ionicons name="pencil" size={16} color="rgba(255,255,255,.8)" />
              </Tap>
            )}
          </View>
          {data && (
            <View style={{ flexDirection: "row", gap: 8, paddingRight: 70 }}>
              {[
                ["Deliveries", String(data.stats.orders)],
                ["Done", String(data.stats.delivered)],
                ["Spent", birr(data.stats.spent)],
              ].map(([k, v]) => (
                <View key={k} style={{ flex: 1, backgroundColor: "rgba(255,255,255,.14)", borderRadius: 16, padding: 10 }}>
                  <Text style={{ color: "rgba(255,255,255,.75)", fontSize: 11, fontWeight: "700" }}>{k}</Text>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: "#fff", fontWeight: "800", fontSize: 16, marginTop: 2 }}>{v}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        <Text style={[type.overline, { marginTop: 8, marginLeft: 4 }]}>SAVED PLACES</Text>
        <Card style={{ padding: 0, borderRadius: 22 }}>
          {data?.places.map((p, i) => (
            <View key={p.id} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 14, minHeight: 68, borderTopWidth: i ? 1 : 0, borderColor: colors.line }}>
              <View style={iconDot}>
                <Ionicons name={p.tag === "home" ? "home" : p.tag === "work" ? "briefcase" : "star"} size={19} color={colors.brand} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "800", fontSize: 16, textTransform: "capitalize" }}>{p.tag}</Text>
                <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 13 }}>{p.label}{p.details ? ` · ${p.details}` : ""}</Text>
              </View>
              <Tap
                hitSlop={10}
                onPress={() =>
                  Alert.alert(`Remove ${p.tag}?`, undefined, [
                    { text: "Keep", style: "cancel" },
                    { text: "Remove", style: "destructive", onPress: () => api(`/places/${p.id}`, { method: "DELETE" }).then(load) },
                  ])
                }
              >
                <Ionicons name="trash-outline" size={18} color={colors.muted} />
              </Tap>
            </View>
          ))}
          <Tap onPress={() => router.push({ pathname: "/(customer)/book/place", params: { which: "dropoff", mode: "save" } })} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 14, minHeight: 64, borderTopWidth: data?.places.length ? 1 : 0, borderColor: colors.line }}>
            <View style={iconDot}>
              <Ionicons name="add" size={22} color={colors.brand} />
            </View>
            <Text style={{ fontWeight: "700", fontSize: 16, color: colors.brand }}>Add a place</Text>
          </Tap>
        </Card>

        <Text style={[type.overline, { marginTop: 8, marginLeft: 4 }]}>SETTINGS</Text>
        <Card style={{ padding: 0, borderRadius: 22 }}>
          <Tap onPress={() => router.push("/settings")} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 14, minHeight: 64 }}>
            <View style={[iconDot, { backgroundColor: colors.paper }]}>
              <Ionicons name="server-outline" size={19} color={colors.ink2} />
            </View>
            <Text style={{ flex: 1, fontSize: 16, fontWeight: "600" }}>Server settings</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Tap>
        </Card>
        <Button title="Sign out" variant="secondary" onPress={signOut} />
      </ScrollView>
    </SafeAreaView>
  );
}

const iconDot = { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.brandSoft, alignItems: "center" as const, justifyContent: "center" as const };

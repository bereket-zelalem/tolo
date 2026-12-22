import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, H1, H2, Muted } from "@/components/ui";
import { api } from "@/lib/api";
import { birr, displayPhone } from "@/lib/format";
import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";
import type { SavedPlace } from "@/lib/types";

export default function Account() {
  const { signOut } = useSession();
  const [data, setData] = useState<{ customer: { name: string; phone: string }; stats: { orders: number; delivered: number; spent: number }; places: SavedPlace[] } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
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
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: "#fff", fontSize: 22, fontWeight: "800" }}>{data?.customer.name?.[0] ?? "?"}</Text>
          </View>
          <View style={{ flex: 1 }}>
            {editing !== null ? (
              <TextInput value={editing} onChangeText={setEditing} autoFocus onSubmitEditing={saveName} onBlur={saveName} placeholder="Your name" style={{ fontSize: 22, fontWeight: "700", borderBottomWidth: 2, borderColor: colors.brand, paddingVertical: 2 }} />
            ) : (
              <Pressable onPress={() => setEditing(data?.customer.name ?? "")} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <H1>{data?.customer.name || "Add your name"}</H1>
                <Ionicons name="pencil" size={16} color={colors.muted} />
              </Pressable>
            )}
            <Muted>{data ? displayPhone(data.customer.phone) : ""}</Muted>
          </View>
        </View>
        {data && (
          <View style={{ flexDirection: "row", gap: 10 }}>
            {[
              ["Deliveries", String(data.stats.orders)],
              ["Completed", String(data.stats.delivered)],
              ["Spent", birr(data.stats.spent)],
            ].map(([k, v]) => (
              <Card key={k} style={{ flex: 1, padding: 12 }}>
                <Text style={{ color: colors.muted, fontSize: 12 }}>{k}</Text>
                <Text style={{ fontWeight: "800", fontSize: 16, marginTop: 2 }}>{v}</Text>
              </Card>
            ))}
          </View>
        )}

        <H2>Saved places</H2>
        <Card style={{ padding: 0 }}>
          {data?.places.map((p, i) => (
            <View key={p.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderTopWidth: i ? 1 : 0, borderColor: colors.line }}>
              <Ionicons name={p.tag === "home" ? "home" : p.tag === "work" ? "briefcase" : "star"} size={20} color={colors.brand} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "700", textTransform: "capitalize" }}>{p.tag}</Text>
                <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 13 }}>{p.label}{p.details ? ` · ${p.details}` : ""}</Text>
              </View>
              <Pressable
                hitSlop={10}
                onPress={() =>
                  Alert.alert(`Remove ${p.tag}?`, undefined, [
                    { text: "Keep", style: "cancel" },
                    { text: "Remove", style: "destructive", onPress: () => api(`/places/${p.id}`, { method: "DELETE" }).then(load) },
                  ])
                }
              >
                <Ionicons name="trash-outline" size={18} color={colors.muted} />
              </Pressable>
            </View>
          ))}
          <Pressable onPress={() => router.push({ pathname: "/(customer)/book/place", params: { which: "dropoff", mode: "save" } })} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderTopWidth: data?.places.length ? 1 : 0, borderColor: colors.line }}>
            <Ionicons name="add-circle" size={20} color={colors.brand} />
            <Text style={{ fontWeight: "600", color: colors.brand }}>Add a place</Text>
          </Pressable>
        </Card>

        <H2>Help</H2>
        <Card style={{ padding: 0 }}>
          <Pressable onPress={() => router.push("/settings")} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
            <Ionicons name="server-outline" size={20} color={colors.ink2} />
            <Text style={{ flex: 1 }}>Server settings</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        </Card>
        <Button title="Sign out" variant="secondary" onPress={async () => { await signOut(); router.replace("/"); }} />
      </ScrollView>
    </SafeAreaView>
  );
}

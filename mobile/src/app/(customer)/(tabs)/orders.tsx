import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { RefreshControl, SectionList, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, H1, Muted, StatusPill, VehicleGlyph } from "@/components/ui";
import { api } from "@/lib/api";
import { birr, dateTime, STATUS_LABEL } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { CustomerOrder } from "@/lib/types";

const LIVE = ["pending_payment", "placed", "assigned", "en_route_pickup", "picked_up"];

export default function Orders() {
  const [orders, setOrders] = useState<CustomerOrder[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    const r = await api<{ orders: CustomerOrder[] }>("/orders").catch(() => ({ orders: [] }));
    setOrders(r.orders);
  }, []);
  useFocusEffect(useCallback(() => void load(), [load]));

  const sections = orders
    ? [
        { title: "On the way", data: orders.filter((o) => LIVE.includes(o.status)) },
        { title: "History", data: orders.filter((o) => !LIVE.includes(o.status)) },
      ].filter((s) => s.data.length)
    : [];

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
      <SectionList
        sections={sections}
        keyExtractor={(o) => o.code}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 30 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        ListHeaderComponent={<H1 style={{ marginBottom: 6 }}>Orders</H1>}
        renderSectionHeader={({ section }) => <Text style={{ fontWeight: "700", color: colors.muted, marginTop: 12, marginBottom: 4 }}>{section.title}</Text>}
        ListEmptyComponent={
          orders ? (
            <View style={{ alignItems: "center", gap: 10, paddingTop: 40 }}>
              <Image source={require("../../../../assets/art/parcel.webp")} style={{ width: 120, height: 130 }} contentFit="contain" />
              <Text style={{ fontWeight: "700", fontSize: 17 }}>No deliveries yet</Text>
              <Muted>Everything you send or receive shows up here.</Muted>
              <Button title="Send something" onPress={() => router.navigate("/(customer)/(tabs)")} style={{ marginTop: 8, alignSelf: "stretch" }} />
            </View>
          ) : undefined
        }
        renderItem={({ item: o }) => (
          <Card onPress={() => router.push(`/(customer)/order/${o.code}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 8 }}>
            <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: colors.paper, alignItems: "center", justifyContent: "center" }}>
              <VehicleGlyph cls={o.vehicleClass} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text numberOfLines={1} style={{ fontWeight: "700" }}>
                {o.direction === "incoming" ? "↙ " : ""}
                {o.pickup.label} → {o.dropoff.label}
              </Text>
              <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 12 }}>{o.itemDescription} · {dateTime(o.createdAt)}</Text>
            </View>
            <View style={{ alignItems: "flex-end", gap: 4 }}>
              <StatusPill status={o.status} label={STATUS_LABEL[o.status]} />
              <Text style={{ fontSize: 12, color: colors.muted }}>{birr(o.price)}</Text>
            </View>
          </Card>
        )}
      />
    </SafeAreaView>
  );
}

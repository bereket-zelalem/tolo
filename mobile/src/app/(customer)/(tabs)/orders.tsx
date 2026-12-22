import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { RefreshControl, SectionList, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, H1, Muted, StatusPill } from "@/components/ui";
import { api } from "@/lib/api";
import { birr, dateTime, STATUS_LABEL } from "@/lib/format";
import { useTabSpace } from "@/components/tabs";
import { colors } from "@/lib/theme";
import type { CustomerOrder } from "@/lib/types";

const ART: Record<string, { src: number; tint: string }> = {
  bicycle: { src: require("../../../../assets/art/rider-bicycle.webp"), tint: "#e6f2ea" },
  motorbike: { src: require("../../../../assets/art/rider-motorbike.webp"), tint: "#fbefcf" },
  car: { src: require("../../../../assets/art/driver-van.webp"), tint: "#e5ebf3" },
  truck: { src: require("../../../../assets/art/movers-truck.webp"), tint: "#ece7dc" },
};

const LIVE = ["pending_payment", "placed", "assigned", "en_route_pickup", "picked_up"];

export default function Orders() {
  const [orders, setOrders] = useState<CustomerOrder[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const tabSpace = useTabSpace();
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
        contentContainerStyle={{ padding: 18, gap: 10, paddingBottom: tabSpace }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        ListHeaderComponent={<H1 style={{ marginBottom: 4, marginTop: 6 }}>Orders</H1>}
        renderSectionHeader={({ section }) => <Text style={{ fontWeight: "800", fontSize: 13, color: colors.muted, marginTop: 14, marginBottom: 8, letterSpacing: 0.5 }}>{section.title.toUpperCase()}</Text>}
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
          <Card onPress={() => router.push(`/(customer)/order/${o.code}`)} style={{ flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 10, padding: 12, borderRadius: 20 }}>
            <View style={{ width: 64, height: 64, borderRadius: 18, backgroundColor: ART[o.vehicleClass].tint, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              <Image source={ART[o.vehicleClass].src} style={{ width: 58, height: 58 }} contentFit="contain" />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text numberOfLines={1} style={{ fontWeight: "800", fontSize: 16 }}>{o.dropoff.label}</Text>
              <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 13 }}>
                {o.direction === "incoming" ? "To you from " : "From "}
                {o.pickup.label}
              </Text>
              <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 12 }}>{dateTime(o.createdAt)}</Text>
            </View>
            <View style={{ alignItems: "flex-end", gap: 6 }}>
              <Text style={{ fontWeight: "800", fontSize: 15 }}>{birr(o.price)}</Text>
              <StatusPill status={o.status} label={STATUS_LABEL[o.status]} />
            </View>
          </Card>
        )}
      />
    </SafeAreaView>
  );
}

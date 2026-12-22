import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MapView, type MapHandle } from "@/components/map-view";
import { Card, Row } from "@/components/ui";
import { api } from "@/lib/api";
import { useBooking } from "@/lib/booking";
import { currentPosition, describe } from "@/lib/location";
import { colors, shadow } from "@/lib/theme";
import type { CustomerOrder, SavedPlace, VehicleClass } from "@/lib/types";

const TILES: { cls: VehicleClass; title: string; sub: string; art: number; size: "envelope" | "small" | "large" | "household"; tint: string }[] = [
  { cls: "bicycle", title: "Bicycle", sub: "Docs & keys", art: require("../../../../assets/art/rider-bicycle.webp"), size: "envelope", tint: "#e6f2ea" },
  { cls: "motorbike", title: "Motorbike", sub: "Parcels", art: require("../../../../assets/art/rider-motorbike.webp"), size: "small", tint: "#fbefcf" },
  { cls: "car", title: "Car / Van", sub: "Bulky items", art: require("../../../../assets/art/driver-van.webp"), size: "large", tint: "#e5ebf3" },
  { cls: "truck", title: "Truck", sub: "House moves", art: require("../../../../assets/art/movers-truck.webp"), size: "household", tint: "#ece7dc" },
];

export default function Home() {
  const { b, set } = useBooking();
  const map = useRef<MapHandle>(null);
  const [me, setMe] = useState<{ name: string; places: SavedPlace[] } | null>(null);
  const [active, setActive] = useState<CustomerOrder | null>(null);
  const [locError, setLocError] = useState<string | null>(null);

  // Pickup defaults to where the customer is, like ride-hailing apps.
  const locate = useCallback(async () => {
    const pos = await currentPosition();
    if ("error" in pos) {
      setLocError(pos.error);
      // No usable GPS: start from the saved home if there is one.
      const r = await api<{ places: SavedPlace[] }>("/me").catch(() => null);
      const home = r?.places.find((p) => p.tag === "home");
      if (home && !b.pickup) {
        set({ pickup: { label: home.label, context: home.context, lat: home.lat, lng: home.lng, details: home.details } });
        map.current?.flyTo(home.lat, home.lng, 16);
      }
      return;
    }
    setLocError(null);
    map.current?.flyTo(pos.lat, pos.lng, 16);
    const d = await describe(pos.lat, pos.lng);
    set({ pickup: { label: d.name, context: d.context, lat: pos.lat, lng: pos.lng, details: b.pickup?.details ?? "" } });
  }, [set, b.pickup]);

  useEffect(() => {
    if (!b.pickup) locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFocusEffect(
    useCallback(() => {
      api<{ customer: { name: string }; places: SavedPlace[] }>("/me").then((r) => setMe({ name: r.customer.name, places: r.places })).catch(() => {});
      api<{ orders: CustomerOrder[] }>("/orders")
        .then((r) => setActive(r.orders.find((o) => ["pending_payment", "placed", "assigned", "en_route_pickup", "picked_up"].includes(o.status)) ?? null))
        .catch(() => {});
    }, []),
  );

  const first = me?.name.split(" ")[0];
  const startWith = (patch: Parameters<typeof set>[0]) => {
    set(patch);
    router.push({ pathname: "/(customer)/book/place", params: { which: "dropoff" } });
  };

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={map}
        markers={b.pickup ? [{ id: "me", kind: "pickup", lat: b.pickup.lat, lng: b.pickup.lng }] : []}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
      />
      <SafeAreaView edges={["top"]} style={{ paddingHorizontal: 16 }} pointerEvents="box-none">
        <Card style={{ ...shadow, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64 }} onPress={() => router.push({ pathname: "/(customer)/book/place", params: { which: "pickup" } })}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand }} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 11, color: colors.muted, fontWeight: "600", textTransform: "uppercase" }}>Pickup{first ? ` · Selam ${first}` : ""}</Text>
            <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: "600", color: colors.ink }}>
              {b.pickup?.label ?? (locError ? "Tap to set pickup" : "Finding you…")}
            </Text>
          </View>
          <Text style={{ color: colors.brand, fontWeight: "700" }}>Change</Text>
        </Card>
        {locError && !b.pickup && <Text style={{ marginTop: 6, color: colors.danger, fontSize: 12, backgroundColor: "#fff", padding: 6, borderRadius: 8 }}>{locError}</Text>}
      </SafeAreaView>

      <Pressable onPress={locate} style={{ position: "absolute", right: 16, bottom: 368, width: 52, height: 52, borderRadius: 26, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", ...shadow }}>
        <Ionicons name="locate" size={22} color={colors.ink} />
      </Pressable>

      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.paper, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 10, ...shadow, shadowOpacity: 0.15 }}>
        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.lineStrong, alignSelf: "center", marginBottom: 12 }} />
        <ScrollView style={{ maxHeight: 350 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 14 }}>
          {active && (
            <Card onPress={() => router.push(`/(customer)/order/${active.code}`)} style={{ backgroundColor: colors.ink, borderColor: colors.ink, flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Ionicons name="navigate-circle" size={30} color={colors.sun} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: "#fff", fontWeight: "700" }}>Delivery in progress</Text>
                <Text numberOfLines={1} style={{ color: "rgba(255,255,255,.7)", fontSize: 13 }}>{active.pickup.label} → {active.dropoff.label}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#fff" />
            </Card>
          )}
          <Pressable
            onPress={() => router.push({ pathname: "/(customer)/book/place", params: { which: "dropoff" } })}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.card, borderRadius: 18, paddingHorizontal: 18, height: 64, borderWidth: 1, borderColor: colors.line }}
          >
            <Ionicons name="search" size={22} color={colors.ink} />
            <Text style={{ flex: 1, fontSize: 19, fontWeight: "700", color: colors.ink }}>Where to?</Text>
            <View style={{ backgroundColor: colors.paper, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, flexDirection: "row", gap: 4, alignItems: "center" }}>
              <Ionicons name="time-outline" size={14} color={colors.ink2} />
              <Text style={{ fontSize: 12, color: colors.ink2, fontWeight: "600" }}>Now</Text>
            </View>
          </Pressable>

          {!!me?.places.length && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {me.places.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => {
                    set({ dropoff: { label: p.label, context: p.context, lat: p.lat, lng: p.lng, details: p.details } });
                    router.push("/(customer)/book/details");
                  }}
                  style={{ flexDirection: "row", gap: 6, alignItems: "center", backgroundColor: colors.card, borderRadius: 999, paddingHorizontal: 16, height: 44, borderWidth: 1, borderColor: colors.line }}
                >
                  <Ionicons name={p.tag === "home" ? "home" : p.tag === "work" ? "briefcase" : "star"} size={14} color={colors.brand} />
                  <Text style={{ fontWeight: "600", textTransform: "capitalize" }}>{p.tag}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}

          <Row style={{ justifyContent: "space-between" }}>
            <Text style={{ fontSize: 16, fontWeight: "700" }}>What are you sending?</Text>
          </Row>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {TILES.map((t) => (
              <Pressable
                key={t.cls}
                onPress={() => startWith({ vehicle: t.cls, packageSize: t.size, helpers: t.cls === "truck" ? 2 : 0 })}
                style={{ width: "48%", flexGrow: 1, backgroundColor: t.tint, borderRadius: 20, padding: 12, height: 116, overflow: "hidden" }}
              >
                <Text style={{ fontWeight: "700", fontSize: 15 }}>{t.title}</Text>
                <Text style={{ color: colors.ink2, fontSize: 12 }}>{t.sub}</Text>
                <Image source={t.art} style={{ position: "absolute", right: -6, bottom: -6, width: 92, height: 80 }} contentFit="contain" />
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

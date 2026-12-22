import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, ScrollView, Text, View } from "react-native";
import { BlurView } from "expo-blur";
import { Tap } from "@/components/ui";
import { useTabSpace } from "@/components/tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MapView, type MapHandle } from "@/components/map-view";
import { api } from "@/lib/api";
import { useBooking, type Spot } from "@/lib/booking";
import { currentPosition, describe } from "@/lib/location";
import { colors, shadow } from "@/lib/theme";
import type { CustomerOrder, SavedPlace, VehicleClass } from "@/lib/types";

const SERVICES: { cls: VehicleClass; title: string; sub: string; art: number; size: "envelope" | "small" | "large" | "household"; tint: string }[] = [
  { cls: "bicycle", title: "Bicycle", sub: "Docs & keys", art: require("../../../../assets/art/rider-bicycle.webp"), size: "envelope", tint: "#e6f2ea" },
  { cls: "motorbike", title: "Motorbike", sub: "Parcels", art: require("../../../../assets/art/rider-motorbike.webp"), size: "small", tint: "#fbefcf" },
  { cls: "car", title: "Car / Van", sub: "Bulky items", art: require("../../../../assets/art/driver-van.webp"), size: "large", tint: "#e5ebf3" },
  { cls: "truck", title: "Truck", sub: "House moves", art: require("../../../../assets/art/movers-truck.webp"), size: "household", tint: "#ece7dc" },
];

const LIVE = ["pending_payment", "placed", "assigned", "en_route_pickup", "picked_up"];

export default function Home() {
  const { b, set } = useBooking();
  const insets = useSafeAreaInsets();
  const map = useRef<MapHandle>(null);
  const [name, setName] = useState("");
  const [places, setPlaces] = useState<SavedPlace[]>([]);
  const [recents, setRecents] = useState<Spot[]>([]);
  const [active, setActive] = useState<CustomerOrder | null>(null);
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [sheetH, setSheetH] = useState(420);
  const tabSpace = useTabSpace();
  // The sheet rises into place once, like an iOS card.
  const rise = useRef(new Animated.Value(300)).current;
  useEffect(() => {
    Animated.spring(rise, { toValue: 0, useNativeDriver: true, speed: 12, bounciness: 6 }).start();
  }, [rise]);

  // Pickup is wherever the customer is; fall back to their saved home.
  const locate = useCallback(async () => {
    setLocating(true);
    const pos = await currentPosition();
    setLocating(false);
    if ("error" in pos) {
      setLocError(pos.error);
      setTimeout(() => setLocError(null), 5000);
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
    set({ pickup: { label: d.name, context: d.context, lat: pos.lat, lng: pos.lng, details: "" } });
  }, [set, b.pickup]);

  useEffect(() => {
    if (!b.pickup) locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFocusEffect(
    useCallback(() => {
      api<{ customer: { name: string }; places: SavedPlace[] }>("/me")
        .then((r) => {
          setName(r.customer.name);
          setPlaces(r.places);
        })
        .catch(() => {});
      api<{ orders: CustomerOrder[] }>("/orders")
        .then((r) => {
          setActive(r.orders.find((o) => LIVE.includes(o.status)) ?? null);
          // Recent destinations double as one-tap suggestions.
          const seen = new Set<string>();
          const list: Spot[] = [];
          for (const o of r.orders) {
            const s = o.direction === "incoming" ? o.pickup : o.dropoff;
            if (seen.has(s.label)) continue;
            seen.add(s.label);
            list.push({ label: s.label, context: s.details || "", lat: s.lat, lng: s.lng, details: s.details });
            if (list.length === 3) break;
          }
          setRecents(list);
        })
        .catch(() => {});
    }, []),
  );

  const goTo = (spot: Spot) => {
    set({ dropoff: spot });
    router.push(b.pickup ? "/(customer)/book/details" : { pathname: "/(customer)/book/place", params: { which: "pickup" } });
  };
  const search = () => router.push({ pathname: "/(customer)/book/place", params: { which: "dropoff" } });
  const first = name.split(" ")[0];
  const shortcuts = [
    ...places.map((p) => ({ key: `p${p.id}`, icon: (p.tag === "home" ? "home" : p.tag === "work" ? "briefcase" : "star") as "home", title: p.tag[0].toUpperCase() + p.tag.slice(1), sub: p.label, spot: { label: p.label, context: p.context, lat: p.lat, lng: p.lng, details: p.details } })),
    ...recents.filter((r) => !places.some((p) => p.label === r.label)).map((r, i) => ({ key: `r${i}`, icon: "time-outline" as "home", title: r.label, sub: "Recent", spot: r })),
  ]
    // Never offer the pickup itself as a destination.
    .filter((x) => !b.pickup || Math.abs(x.spot.lat - b.pickup.lat) + Math.abs(x.spot.lng - b.pickup.lng) > 0.0008)
    .slice(0, 2);

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <MapView
        ref={map}
        markers={b.pickup ? [{ id: "me", kind: "pickup", lat: b.pickup.lat, lng: b.pickup.lng }] : []}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: sheetH - 28 }}
      />

      {/* Floating top bar */}
      <View style={{ position: "absolute", top: insets.top + 8, left: 16, right: 16, flexDirection: "row", gap: 10, alignItems: "center" }} pointerEvents="box-none">
        <Tap onPress={() => router.push("/(customer)/(tabs)/account")} style={roundBtn}>
          <Text style={{ fontWeight: "800", fontSize: 17, color: colors.brand }}>{first ? first[0].toUpperCase() : "?"}</Text>
        </Tap>
        <Tap
          onPress={() => router.push({ pathname: "/(customer)/book/place", params: { which: "pickup" } })}
          style={{ flex: 1 }}
        >
          <View style={{ height: 54, borderRadius: 27, overflow: "hidden", flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, ...shadow }}>
          <BlurView intensity={60} tint="light" experimentalBlurMethod="dimezisBlurView" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(255,255,255,.78)" }} />
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand }} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 11, color: colors.muted, fontWeight: "700" }}>PICKUP</Text>
            <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: "700", color: colors.ink }}>
              {b.pickup?.label ?? (locating ? "Finding you…" : "Set pickup")}
            </Text>
          </View>
          <Ionicons name="chevron-down" size={18} color={colors.muted} />
          </View>
        </Tap>
      </View>

      {/* Bottom sheet */}
      <Animated.View onLayout={(e) => setSheetH(e.nativeEvent.layout.height)} style={{ position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.paper, borderTopLeftRadius: 32, borderTopRightRadius: 32, ...shadow, shadowOpacity: 0.16, transform: [{ translateY: rise }] }}>
        <View style={{ position: "absolute", right: 16, top: -68 }}>
          <Tap onPress={locate} style={roundBtn}>
            <Ionicons name="locate" size={24} color={colors.ink} />
          </Tap>
        </View>
        {locError && (
          <Text style={{ position: "absolute", left: 16, right: 84, top: -60, backgroundColor: "#fff", color: colors.danger, padding: 10, borderRadius: 12, fontSize: 13, overflow: "hidden" }}>{locError}</Text>
        )}
        <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong, alignSelf: "center", marginTop: 10, marginBottom: 14 }} />
        <ScrollView style={{ maxHeight: 520 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: tabSpace, gap: 14 }}>
          {active && (
            <Tap onPress={() => router.push(`/(customer)/order/${active.code}`)} style={{ backgroundColor: colors.ink, borderRadius: 20, padding: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.sun, alignItems: "center", justifyContent: "center" }}>
                <Ionicons name="navigate" size={22} color={colors.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>Delivery in progress</Text>
                <Text numberOfLines={1} style={{ color: "rgba(255,255,255,.7)", fontSize: 13 }}>{active.pickup.label} → {active.dropoff.label}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#fff" />
            </Tap>
          )}

          <Text style={{ fontSize: 30, fontWeight: "800", color: colors.ink, letterSpacing: -0.9 }}>{first ? `Selam, ${first}` : "Selam"}</Text>

          <Tap onPress={search} style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.card, borderRadius: 22, paddingHorizontal: 18, height: 64, ...shadow, shadowOpacity: 0.07 }}>
            <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: colors.ink }} />
            <Text style={{ flex: 1, fontSize: 20, fontWeight: "800", color: colors.ink }}>Where to?</Text>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="arrow-forward" size={20} color="#fff" />
            </View>
          </Tap>

          {shortcuts.length > 0 && (
            <View>
              {shortcuts.map((s, i) => (
                <Tap key={s.key} onPress={() => goTo(s.spot)} scale={0.98} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 62, borderTopWidth: i ? 1 : 0, borderColor: colors.line }}>
                  <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.fill, alignItems: "center", justifyContent: "center" }}>
                    <Ionicons name={s.icon} size={19} color={colors.ink2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: "700", color: colors.ink }}>{s.title}</Text>
                    <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{s.sub}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.lineStrong} />
                </Tap>
              ))}
            </View>
          )}

          <Text style={{ fontSize: 17, fontWeight: "800", color: colors.ink, marginTop: 2 }}>What are you sending?</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {SERVICES.map((sv) => (
              <View key={sv.cls} style={{ width: "48.5%" }}>
              <Tap
                onPress={() => {
                  set({ vehicle: sv.cls, packageSize: sv.size, helpers: sv.cls === "truck" ? 2 : 0 });
                  search();
                }}
                style={{ width: "100%", height: 128, backgroundColor: sv.tint, borderRadius: 24, padding: 15, overflow: "hidden" }}
              >
                <Text style={{ fontWeight: "800", fontSize: 16, color: colors.ink }}>{sv.title}</Text>
                <Text style={{ color: colors.ink2, fontSize: 13 }}>{sv.sub}</Text>
                <Image source={sv.art} style={{ position: "absolute", right: -6, bottom: -6, width: 108, height: 92 }} contentFit="contain" />
              </Tap>
              </View>
            ))}
          </View>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const roundBtn = { width: 52, height: 52, borderRadius: 26, backgroundColor: "#fff", alignItems: "center" as const, justifyContent: "center" as const, ...shadow };

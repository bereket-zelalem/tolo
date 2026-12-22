import { Ionicons } from "@expo/vector-icons";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, View } from "react-native";
import { ErrorText } from "@/components/ui";
import { api } from "@/lib/api";
import { useBooking, type Spot } from "@/lib/booking";
import { currentPosition, describe } from "@/lib/location";
import { colors } from "@/lib/theme";
import type { SavedPlace, Suggestion } from "@/lib/types";

/** Search a place (OpenStreetMap, Addis only), use GPS, pick a saved place, or drop a pin. */
export default function PlaceSearch() {
  const { which, mode } = useLocalSearchParams<{ which: "pickup" | "dropoff"; mode?: "save" }>();
  const { b, set } = useBooking();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Suggestion[]>([]);
  const [saved, setSaved] = useState<SavedPlace[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const near = b.pickup ?? b.dropoff;

  useEffect(() => {
    api<{ places: SavedPlace[] }>("/me").then((r) => setSaved(r.places)).catch(() => {});
  }, []);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const qs = `q=${encodeURIComponent(query)}${near ? `&lat=${near.lat}&lng=${near.lng}` : ""}`;
        const r = await api<{ places: Suggestion[] }>(`/api/places?${qs}`);
        if (!cancelled) setResults(r.places);
      } catch {
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (spot: Spot) => {
    if (mode === "save") {
      router.replace({ pathname: "/(customer)/book/pin", params: { which, mode, lat: String(spot.lat), lng: String(spot.lng), label: spot.label, context: spot.context } });
      return;
    }
    set(which === "pickup" ? { pickup: spot } : { dropoff: spot });
    // Still missing the other end (e.g. GPS was off): ask for it, then go straight to prices.
    if (which === "dropoff" && !b.pickup) {
      setQ("");
      router.setParams({ which: "pickup" });
    } else if (which === "dropoff" || b.dropoff) router.replace("/(customer)/book/details");
    else router.back();
  };

  const useGps = async () => {
    const pos = await currentPosition();
    if ("error" in pos) return setError(pos.error);
    const d = await describe(pos.lat, pos.lng);
    choose({ label: d.name, context: d.context, lat: pos.lat, lng: pos.lng, details: "" });
  };

  const title = mode === "save" ? "Save a place" : which === "pickup" ? "Where from?" : "Where to?";

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title }} />
      <View style={{ padding: 16, gap: 10 }}>
        {mode !== "save" && (
          <View style={{ backgroundColor: colors.card, borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 6 }}>
            <SpotRow letter="A" color={colors.brand} label={b.pickup?.label ?? "Pickup"} active={which === "pickup"} onPress={() => router.setParams({ which: "pickup" })} />
            <View style={{ height: 1, backgroundColor: colors.line, marginLeft: 44 }} />
            <SpotRow letter="B" color={colors.ink} label={b.dropoff?.label ?? "Where to?"} active={which === "dropoff"} onPress={() => router.setParams({ which: "dropoff" })} />
          </View>
        )}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.card, borderRadius: 14, borderWidth: 1.5, borderColor: colors.brand, paddingHorizontal: 14, height: 56 }}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            autoFocus
            placeholder="Building, street, landmark…"
            placeholderTextColor={colors.muted}
            style={{ flex: 1, fontSize: 16, color: colors.ink }}
            returnKeyType="search"
          />
          {loading && <ActivityIndicator size="small" color={colors.muted} />}
          {!!q && !loading && (
            <Pressable onPress={() => setQ("")} hitSlop={10}>
              <Ionicons name="close-circle" size={18} color={colors.muted} />
            </Pressable>
          )}
        </View>
        <ErrorText>{error}</ErrorText>
      </View>
      <FlatList
        keyboardShouldPersistTaps="handled"
        data={q.trim().length >= 2 ? results : []}
        keyExtractor={(r) => r.id}
        ListHeaderComponent={
          <View>
            <Item icon="locate" tone title="Use my current location" sub="GPS" onPress={useGps} />
            <Item
              icon="map-outline"
              title="Set location on map"
              sub="Move the map so the pin sits on the gate"
              onPress={() => {
                const s = (which === "pickup" ? b.pickup : b.dropoff) ?? b.pickup;
                router.replace({ pathname: "/(customer)/book/pin", params: { which, mode: mode ?? "", lat: s ? String(s.lat) : "", lng: s ? String(s.lng) : "" } });
              }}
            />
            {q.trim().length < 2 &&
              mode !== "save" &&
              saved.map((p) => (
                <Item
                  key={p.id}
                  icon={p.tag === "home" ? "home" : p.tag === "work" ? "briefcase" : "star"}
                  title={p.tag[0].toUpperCase() + p.tag.slice(1)}
                  sub={p.label}
                  onPress={() => choose({ label: p.label, context: p.context, lat: p.lat, lng: p.lng, details: p.details })}
                />
              ))}
          </View>
        }
        ListEmptyComponent={
          q.trim().length >= 2 && !loading ? <Text style={{ textAlign: "center", color: colors.muted, padding: 24 }}>No places found in Addis Ababa.</Text> : undefined
        }
        renderItem={({ item }) => <Item icon="location-outline" title={item.name} sub={item.context} onPress={() => choose({ label: item.name, context: item.context, lat: item.lat, lng: item.lng, details: "" })} />}
      />
    </View>
  );
}

function SpotRow({ letter, color, label, active, onPress }: { letter: string; color: string; label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 10, minHeight: 50, borderRadius: 12, backgroundColor: active ? colors.paper : "transparent" }}>
      <View style={{ width: 22, height: 22, borderRadius: letter === "A" ? 11 : 6, backgroundColor: color, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: "#fff", fontSize: 11, fontWeight: "800" }}>{letter}</Text>
      </View>
      <Text numberOfLines={1} style={{ flex: 1, fontSize: 15, fontWeight: active ? "700" : "500", color: colors.ink }}>{label}</Text>
    </Pressable>
  );
}

function Item({ icon, title, sub, onPress, tone }: { icon: React.ComponentProps<typeof Ionicons>["name"]; title: string; sub?: string; onPress: () => void; tone?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, minHeight: 68, paddingVertical: 10, backgroundColor: pressed ? colors.card : "transparent" })}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: tone ? colors.brandSoft : colors.card, alignItems: "center", justifyContent: "center", borderWidth: tone ? 0 : 1, borderColor: colors.line }}>
        <Ionicons name={icon} size={18} color={tone ? colors.brand : colors.ink2} />
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: "600", color: colors.ink }}>{title}</Text>
        {!!sub && <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{sub}</Text>}
      </View>
    </Pressable>
  );
}

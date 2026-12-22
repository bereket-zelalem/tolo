import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { MapView } from "@/components/map-view";
import { Button, Card, ErrorText, Field, H2, Muted } from "@/components/ui";
import { api } from "@/lib/api";
import { useBooking } from "@/lib/booking";
import { birr, km, minutes, VEHICLE_LABEL } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { PackageSize, VehicleQuote } from "@/lib/types";

const SIZES: { id: PackageSize; label: string; hint: string }[] = [
  { id: "envelope", label: "Envelope", hint: "Docs, keys" },
  { id: "small", label: "Small", hint: "Shoebox" },
  { id: "medium", label: "Medium", hint: "Microwave" },
  { id: "large", label: "Large", hint: "TV, fridge" },
  { id: "household", label: "Household", hint: "Full move" },
];

const ART: Record<string, number> = {
  bicycle: require("../../../../assets/art/rider-bicycle.webp"),
  motorbike: require("../../../../assets/art/rider-motorbike.webp"),
  car: require("../../../../assets/art/driver-van.webp"),
  truck: require("../../../../assets/art/movers-truck.webp"),
};

export default function Details() {
  const { b, set } = useBooking();
  const [quotes, setQuotes] = useState<VehicleQuote[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!b.pickup || !b.dropoff) return;
    let cancelled = false;
    setLoading(true);
    api<{ quotes: VehicleQuote[] }>("/api/quote", {
      body: {
        pickup: { lat: b.pickup.lat, lng: b.pickup.lng },
        dropoff: { lat: b.dropoff.lat, lng: b.dropoff.lng },
        packageSize: b.packageSize,
        helpers: b.helpers,
        floorsPickup: b.floorsPickup,
        floorsDropoff: b.floorsDropoff,
      },
    })
      .then((r) => !cancelled && setQuotes(r.quotes))
      .catch(() => {})
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [b.pickup, b.dropoff, b.packageSize, b.helpers, b.floorsPickup, b.floorsDropoff]);

  if (!b.pickup || !b.dropoff) {
    return (
      <View style={{ padding: 24 }}>
        <Button title="Choose the route" onPress={() => router.replace({ pathname: "/(customer)/book/place", params: { which: b.pickup ? "dropoff" : "pickup" } })} />
      </View>
    );
  }

  const selected = quotes?.find((q) => q.id === b.vehicle && q.ok) ?? quotes?.find((q) => q.ok) ?? null;
  const isTruck = selected?.id === "truck";
  const missing = {
    pickupDetails: b.pickup.details.trim().length < 3,
    dropoffDetails: b.dropoff.details.trim().length < 3,
    item: b.itemDescription.trim().length < 2,
  };
  const valid = !!selected && !Object.values(missing).some(Boolean);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
      <View style={{ height: 170 }}>
        <MapView markers={[{ id: "a", kind: "pickup", ...b.pickup }, { id: "b", kind: "dropoff", ...b.dropoff }]} line />
      </View>
      <View style={{ padding: 16, gap: 16 }}>
        <Card style={{ gap: 12 }}>
          <RouteLine letter="A" color={colors.brand} title={b.pickup.label} onPress={() => router.push({ pathname: "/(customer)/book/place", params: { which: "pickup" } })} />
          <Field
            value={b.pickup.details}
            onChangeText={(v) => set({ pickup: { ...b.pickup!, details: v } })}
            placeholder="Pickup landmark — e.g. behind Dashen Bank, blue gate"
            error={touched && missing.pickupDetails ? "Add a landmark so the rider finds the door" : null}
          />
          <RouteLine letter="B" color={colors.ink} title={b.dropoff.label} onPress={() => router.push({ pathname: "/(customer)/book/place", params: { which: "dropoff" } })} />
          <Field
            value={b.dropoff.details}
            onChangeText={(v) => set({ dropoff: { ...b.dropoff!, details: v } })}
            placeholder="Drop-off landmark — e.g. 3rd floor, office 12"
            error={touched && missing.dropoffDetails ? "Add a landmark for the drop-off" : null}
          />
        </Card>

        <H2>What are you sending?</H2>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {SIZES.map((s) => {
            const on = b.packageSize === s.id;
            return (
              <Pressable
                key={s.id}
                onPress={() => set({ packageSize: s.id, ...(s.id === "household" ? { helpers: Math.max(b.helpers, 2), vehicle: "truck" } : {}) })}
                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 14, backgroundColor: on ? colors.ink : colors.card, borderWidth: 1, borderColor: on ? colors.ink : colors.lineStrong }}
              >
                <Text style={{ fontWeight: "700", color: on ? "#fff" : colors.ink }}>{s.label}</Text>
                <Text style={{ fontSize: 12, color: on ? "rgba(255,255,255,.7)" : colors.muted }}>{s.hint}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Field
          value={b.itemDescription}
          onChangeText={(v) => set({ itemDescription: v })}
          placeholder="What is it? e.g. Laptop, 2 suitcases, sofa"
          error={touched && missing.item ? "Tell the rider what they're carrying" : null}
        />
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ fontSize: 15, color: colors.ink2 }}>Fragile — handle with care</Text>
          <Switch value={b.fragile} onValueChange={(v) => set({ fragile: v })} trackColor={{ true: colors.brand }} />
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <H2>Choose a vehicle</H2>
          {loading && <ActivityIndicator color={colors.muted} />}
        </View>
        <View style={{ gap: 10 }}>
          {(quotes ?? []).map((q) => {
            const on = selected?.id === q.id;
            return (
              <Pressable
                key={q.id}
                disabled={!q.ok}
                onPress={() => set({ vehicle: q.id, helpers: q.id === "truck" ? Math.max(b.helpers, 2) : q.id === "car" ? b.helpers : 0 })}
                style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 18, backgroundColor: colors.card, borderWidth: on ? 2 : 1, borderColor: on ? colors.brand : colors.line, opacity: q.ok ? 1 : 0.45 }}
              >
                <Image source={ART[q.id]} style={{ width: 64, height: 54 }} contentFit="contain" />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "700", fontSize: 15 }}>{VEHICLE_LABEL[q.id]}</Text>
                  <Text style={{ color: colors.muted, fontSize: 13 }}>
                    {q.ok ? `${minutes(q.etaMinutes!)} · ${km(q.distanceKm!)}` : q.reason === "size" ? "Too small for this item" : (q.error ?? "Unavailable")}
                  </Text>
                </View>
                {q.ok && <Text style={{ fontWeight: "800", fontSize: 16 }}>{birr(q.total!)}</Text>}
              </Pressable>
            );
          })}
          {selected?.peak && <Muted>Peak-hour pricing applies (07–09, 17–19).</Muted>}
        </View>

        {(isTruck || selected?.id === "car") && (
          <Card style={{ gap: 14 }}>
            <Stepper label="Loaders" sub={isTruck ? "Crew to carry and load" : "Extra hands"} value={b.helpers} min={0} max={4} onChange={(v) => set({ helpers: v })} />
            {isTruck && (
              <>
                <Stepper label="Floors at pickup" sub="No lift" value={b.floorsPickup} min={0} max={20} onChange={(v) => set({ floorsPickup: v })} />
                <Stepper label="Floors at drop-off" sub="No lift" value={b.floorsDropoff} min={0} max={20} onChange={(v) => set({ floorsDropoff: v })} />
              </>
            )}
          </Card>
        )}
        <ErrorText>{touched && !selected ? "No vehicle can take this trip. Try a different size or route." : null}</ErrorText>
      </View>
      <View style={{ paddingHorizontal: 16 }}>
        <Button
          title={selected ? `Continue · ${birr(selected.total!)}` : "Continue"}
          icon="arrow-forward"
          onPress={() => {
            setTouched(true);
            if (!valid) return;
            set({ vehicle: selected!.id });
            router.push("/(customer)/book/review");
          }}
        />
      </View>
    </ScrollView>
  );
}

function RouteLine({ letter, color, title, onPress }: { letter: string; color: string; title: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ width: 22, height: 22, borderRadius: letter === "A" ? 11 : 6, backgroundColor: color, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: "#fff", fontSize: 11, fontWeight: "800" }}>{letter}</Text>
      </View>
      <Text numberOfLines={1} style={{ flex: 1, fontWeight: "700", fontSize: 15 }}>{title}</Text>
      <Ionicons name="create-outline" size={18} color={colors.muted} />
    </Pressable>
  );
}

function Stepper({ label, sub, value, min, max, onChange }: { label: string; sub: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: "600" }}>{label}</Text>
        <Text style={{ color: colors.muted, fontSize: 12 }}>{sub}</Text>
      </View>
      <Pressable onPress={() => onChange(Math.max(min, value - 1))} style={stepBtn}>
        <Ionicons name="remove" size={18} />
      </Pressable>
      <Text style={{ width: 36, textAlign: "center", fontWeight: "700", fontSize: 16 }}>{value}</Text>
      <Pressable onPress={() => onChange(Math.min(max, value + 1))} style={stepBtn}>
        <Ionicons name="add" size={18} />
      </Pressable>
    </View>
  );
}
const stepBtn = { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.lineStrong, alignItems: "center" as const, justifyContent: "center" as const, backgroundColor: colors.card };

import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MapView } from "@/components/map-view";
import { Button, ErrorText, Field, Muted } from "@/components/ui";
import { api } from "@/lib/api";
import { useBooking } from "@/lib/booking";
import { birr, km, minutes, VEHICLE_LABEL } from "@/lib/format";
import { colors, shadow } from "@/lib/theme";
import type { CustomerOrder, PackageSize, PaymentMethod, VehicleQuote } from "@/lib/types";

const SIZES: { id: PackageSize; label: string }[] = [
  { id: "envelope", label: "Documents" },
  { id: "small", label: "Small" },
  { id: "medium", label: "Medium" },
  { id: "large", label: "Large" },
  { id: "household", label: "House move" },
];

const PAY: { id: PaymentMethod; name: string; icon: React.ComponentProps<typeof Ionicons>["name"] }[] = [
  { id: "cash", name: "Cash", icon: "cash-outline" },
  { id: "telebirr", name: "telebirr", icon: "phone-portrait-outline" },
  { id: "cbe_birr", name: "CBE Birr", icon: "business-outline" },
  { id: "chapa", name: "Chapa", icon: "card-outline" },
];

const ART: Record<string, number> = {
  bicycle: require("../../../../assets/art/rider-bicycle.webp"),
  motorbike: require("../../../../assets/art/rider-motorbike.webp"),
  car: require("../../../../assets/art/driver-van.webp"),
  truck: require("../../../../assets/art/movers-truck.webp"),
};

/** One screen from route to booked: pick a vehicle, pick how to pay, book. Everything else is optional. */
export default function ChooseRide() {
  const { b, set, reset } = useBooking();
  const insets = useSafeAreaInsets();
  const [quotes, setQuotes] = useState<VehicleQuote[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(false);
  const [someoneElse, setSomeoneElse] = useState(false);
  const [me, setMe] = useState<{ name: string; phone: string } | null>(null);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ customer: { name: string; phone: string } }>("/me").then((r) => setMe(r.customer)).catch(() => {});
  }, []);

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

  const samePlace = Math.abs(b.pickup.lat - b.dropoff.lat) + Math.abs(b.pickup.lng - b.dropoff.lng) < 0.0008;
  const selected = quotes?.find((q) => q.id === b.vehicle && q.ok) ?? quotes?.find((q) => q.ok) ?? null;
  const isTruck = selected?.id === "truck";
  const recipientOk = !someoneElse || b.recipientPhone.replace(/\D/g, "").length >= 9;

  const book = async () => {
    if (!selected || !me || !b.pickup || !b.dropoff) return;
    if (!recipientOk) {
      setMore(true);
      return setError("Add the recipient's phone number, or switch off “Someone else receives it”.");
    }
    setPlacing(true);
    setError(null);
    try {
      const res = await api<{ order: CustomerOrder; checkoutUrl: string | null }>("/orders", {
        body: {
          pickup: { label: b.pickup.label, details: b.pickup.details, lat: b.pickup.lat, lng: b.pickup.lng },
          dropoff: { label: b.dropoff.label, details: b.dropoff.details, lat: b.dropoff.lat, lng: b.dropoff.lng },
          packageSize: b.packageSize,
          vehicleClass: selected.id,
          itemDescription: b.itemDescription,
          weightKg: 0,
          fragile: b.fragile,
          helpers: b.helpers,
          floorsPickup: b.floorsPickup,
          floorsDropoff: b.floorsDropoff,
          senderName: me.name || "Tolo customer",
          senderPhone: me.phone,
          recipientName: someoneElse ? b.recipientName : "",
          recipientPhone: someoneElse ? b.recipientPhone : "",
          notes: b.notes,
          paymentMethod: b.payment,
          scheduledFor: null,
        },
      });
      reset();
      router.dismissAll();
      router.push(`/(customer)/order/${res.order.code}`);
      if (res.checkoutUrl) await WebBrowser.openBrowserAsync(res.checkoutUrl);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPlacing(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 200 }} keyboardShouldPersistTaps="handled">
        <View style={{ height: 190 }}>
          <MapView markers={[{ id: "a", kind: "pickup", ...b.pickup }, { id: "b", kind: "dropoff", ...b.dropoff }]} line />
        </View>
        <View style={{ padding: 16, gap: 14 }}>
          <View style={{ backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line }}>
            <RouteLine letter="A" color={colors.brand} title={b.pickup.label} onPress={() => router.push({ pathname: "/(customer)/book/place", params: { which: "pickup" } })} />
            <View style={{ height: 1, backgroundColor: colors.line, marginLeft: 56 }} />
            <RouteLine letter="B" color={colors.ink} title={b.dropoff.label} onPress={() => router.push({ pathname: "/(customer)/book/place", params: { which: "dropoff" } })} />
          </View>

          <View style={{ gap: 10 }}>
            {!quotes && loading && <ActivityIndicator style={{ padding: 30 }} color={colors.muted} />}
            {(quotes ?? []).map((q) => {
              const on = selected?.id === q.id;
              return (
                <Pressable
                  key={q.id}
                  disabled={!q.ok}
                  onPress={() => set({ vehicle: q.id, helpers: q.id === "truck" ? Math.max(b.helpers, 2) : q.id === "car" ? b.helpers : 0 })}
                  style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 14, minHeight: 84, borderRadius: 20, backgroundColor: on ? colors.brandSoft : colors.card, borderWidth: on ? 2 : 1, borderColor: on ? colors.brand : colors.line, opacity: q.ok ? 1 : 0.4 }}
                >
                  <Image source={ART[q.id]} style={{ width: 72, height: 62 }} contentFit="contain" />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: "800", fontSize: 17 }}>{VEHICLE_LABEL[q.id]}</Text>
                    <Text style={{ color: colors.muted, fontSize: 14 }}>
                      {q.ok ? `${minutes(q.etaMinutes!)} · ${km(q.distanceKm!)}` : q.reason === "size" ? "Too small for this load" : (q.error ?? "Unavailable")}
                    </Text>
                  </View>
                  {q.ok && <Text style={{ fontWeight: "800", fontSize: 18 }}>{birr(q.total!)}</Text>}
                </Pressable>
              );
            })}
            {selected?.peak && <Muted>Peak-hour pricing (07–09, 17–19).</Muted>}
          </View>

          {(isTruck || selected?.id === "car") && (
            <View style={{ backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 16 }}>
              <Stepper label="Loaders" sub={isTruck ? "Crew to carry and load" : "Extra hands"} value={b.helpers} min={0} max={4} onChange={(v) => set({ helpers: v })} />
              {isTruck && (
                <>
                  <Stepper label="Floors at pickup" sub="No lift" value={b.floorsPickup} min={0} max={20} onChange={(v) => set({ floorsPickup: v })} />
                  <Stepper label="Floors at drop-off" sub="No lift" value={b.floorsDropoff} min={0} max={20} onChange={(v) => set({ floorsDropoff: v })} />
                </>
              )}
            </View>
          )}

          <Pressable onPress={() => setMore(!more)} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 16, borderRadius: 18, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line }}>
            <Ionicons name="options-outline" size={20} color={colors.ink2} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "700", fontSize: 15 }}>More options</Text>
              <Text style={{ color: colors.muted, fontSize: 13 }}>Optional · item, landmarks, recipient, note</Text>
            </View>
            <Ionicons name={more ? "chevron-up" : "chevron-down"} size={20} color={colors.muted} />
          </Pressable>

          {more && (
            <View style={{ gap: 14 }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {SIZES.map((s) => {
                  const on = b.packageSize === s.id;
                  return (
                    <Pressable
                      key={s.id}
                      onPress={() => set({ packageSize: s.id, ...(s.id === "household" ? { helpers: Math.max(b.helpers, 2), vehicle: "truck" } : {}) })}
                      style={{ paddingHorizontal: 18, height: 46, justifyContent: "center", borderRadius: 23, backgroundColor: on ? colors.ink : colors.card, borderWidth: 1, borderColor: on ? colors.ink : colors.lineStrong }}
                    >
                      <Text style={{ fontWeight: "700", fontSize: 15, color: on ? "#fff" : colors.ink }}>{s.label}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <Field value={b.itemDescription} onChangeText={(v) => set({ itemDescription: v })} placeholder="What is it? e.g. laptop, sofa" />
              <Field value={b.pickup.details} onChangeText={(v) => set({ pickup: { ...b.pickup!, details: v } })} placeholder="Pickup landmark, e.g. blue gate" />
              <Field value={b.dropoff.details} onChangeText={(v) => set({ dropoff: { ...b.dropoff!, details: v } })} placeholder="Drop-off landmark, e.g. 3rd floor" />
              <Toggle label="Fragile, handle with care" value={b.fragile} onChange={(v) => set({ fragile: v })} />
              <Toggle label="Someone else receives it" value={someoneElse} onChange={setSomeoneElse} />
              {someoneElse && (
                <>
                  <Field value={b.recipientName} onChangeText={(v) => set({ recipientName: v })} placeholder="Their name" />
                  <Field value={b.recipientPhone} onChangeText={(v) => set({ recipientPhone: v })} keyboardType="phone-pad" placeholder="Their phone, 09xx xx xx xx" hint="They get an SMS with the delivery code." />
                </>
              )}
              <Field value={b.notes} onChangeText={(v) => set({ notes: v })} placeholder="Note for the rider" />
            </View>
          )}
        </View>
      </ScrollView>

      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.paper, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 + insets.bottom, gap: 10, ...shadow, shadowOpacity: 0.12 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {PAY.map((m) => {
            const on = b.payment === m.id;
            return (
              <Pressable key={m.id} onPress={() => set({ payment: m.id })} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, height: 44, borderRadius: 22, backgroundColor: on ? colors.ink : colors.card, borderWidth: 1, borderColor: on ? colors.ink : colors.lineStrong }}>
                <Ionicons name={m.icon} size={17} color={on ? "#fff" : colors.ink2} />
                <Text style={{ fontWeight: "700", color: on ? "#fff" : colors.ink }}>{m.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <ErrorText>{samePlace ? "Pickup and drop-off are the same place. Change one of them." : error}</ErrorText>
        <Button
          title={selected ? `Book ${VEHICLE_LABEL[selected.id]} · ${birr(selected.total!)}` : loading ? "Getting prices…" : "No vehicle for this trip"}
          onPress={book}
          loading={placing}
          disabled={!selected || !me || samePlace}
          style={{ height: 60 }}
        />
      </View>
    </View>
  );
}

function RouteLine({ letter, color, title, onPress }: { letter: string; color: string; title: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 56, paddingHorizontal: 16 }}>
      <View style={{ width: 26, height: 26, borderRadius: letter === "A" ? 13 : 7, backgroundColor: color, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ color: "#fff", fontSize: 12, fontWeight: "800" }}>{letter}</Text>
      </View>
      <Text numberOfLines={1} style={{ flex: 1, fontWeight: "700", fontSize: 16 }}>{title}</Text>
      <Text style={{ color: colors.brand, fontWeight: "700" }}>Change</Text>
    </Pressable>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable onPress={() => onChange(!value)} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48 }}>
      <Text style={{ fontSize: 15, color: colors.ink }}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.brand }} />
    </Pressable>
  );
}

function Stepper({ label, sub, value, min, max, onChange }: { label: string; sub: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: "700", fontSize: 15 }}>{label}</Text>
        <Text style={{ color: colors.muted, fontSize: 13 }}>{sub}</Text>
      </View>
      <Pressable onPress={() => onChange(Math.max(min, value - 1))} style={stepBtn} hitSlop={6}>
        <Ionicons name="remove" size={22} />
      </Pressable>
      <Text style={{ width: 44, textAlign: "center", fontWeight: "800", fontSize: 18 }}>{value}</Text>
      <Pressable onPress={() => onChange(Math.min(max, value + 1))} style={stepBtn} hitSlop={6}>
        <Ionicons name="add" size={22} />
      </Pressable>
    </View>
  );
}
const stepBtn = { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: colors.lineStrong, alignItems: "center" as const, justifyContent: "center" as const, backgroundColor: colors.card };

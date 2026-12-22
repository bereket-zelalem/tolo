import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Button, Card, ErrorText, Field, H2, Muted } from "@/components/ui";
import { api } from "@/lib/api";
import { useBooking } from "@/lib/booking";
import { birr, displayPhone, VEHICLE_LABEL } from "@/lib/format";
import { colors } from "@/lib/theme";
import type { CustomerOrder, PaymentMethod, VehicleQuote } from "@/lib/types";

const METHODS: { id: PaymentMethod; name: string; sub: string; icon: React.ComponentProps<typeof Ionicons>["name"] }[] = [
  { id: "telebirr", name: "telebirr", sub: "Pay from your telebirr wallet", icon: "phone-portrait-outline" },
  { id: "cbe_birr", name: "CBE Birr", sub: "Commercial Bank of Ethiopia", icon: "business-outline" },
  { id: "chapa", name: "Chapa", sub: "Cards, wallets and bank apps", icon: "card-outline" },
  { id: "cash", name: "Cash", sub: "Pay the rider at pickup", icon: "cash-outline" },
];

export default function Review() {
  const { b, set, reset } = useBooking();
  const [me, setMe] = useState<{ name: string; phone: string } | null>(null);
  const [quote, setQuote] = useState<VehicleQuote | null>(null);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ customer: { name: string; phone: string } }>("/me").then((r) => setMe(r.customer)).catch(() => {});
    if (!b.pickup || !b.dropoff) return;
    api<{ quotes: VehicleQuote[] }>("/api/quote", {
      body: { pickup: b.pickup, dropoff: b.dropoff, packageSize: b.packageSize, helpers: b.helpers, floorsPickup: b.floorsPickup, floorsDropoff: b.floorsDropoff },
    }).then((r) => setQuote(r.quotes.find((q) => q.id === b.vehicle) ?? null));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const place = async () => {
    if (!b.pickup || !b.dropoff || !b.vehicle || !me) return;
    setPlacing(true);
    setError(null);
    try {
      const res = await api<{ order: CustomerOrder; checkoutUrl: string | null }>("/orders", {
        body: {
          pickup: { label: b.pickup.label, details: b.pickup.details, lat: b.pickup.lat, lng: b.pickup.lng },
          dropoff: { label: b.dropoff.label, details: b.dropoff.details, lat: b.dropoff.lat, lng: b.dropoff.lng },
          packageSize: b.packageSize,
          vehicleClass: b.vehicle,
          itemDescription: b.itemDescription,
          weightKg: 0,
          fragile: b.fragile,
          helpers: b.helpers,
          floorsPickup: b.floorsPickup,
          floorsDropoff: b.floorsDropoff,
          senderName: me.name || "Tolo customer",
          senderPhone: me.phone,
          recipientName: b.recipientName,
          recipientPhone: b.recipientPhone,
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

  const ready = b.recipientName.trim().length >= 2 && b.recipientPhone.replace(/\D/g, "").length >= 9;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Card style={{ gap: 10 }}>
        <Text style={{ color: colors.muted, fontSize: 12, fontWeight: "700", textTransform: "uppercase" }}>{VEHICLE_LABEL[b.vehicle ?? "motorbike"]}</Text>
        <Text style={{ fontWeight: "700" }}>{b.pickup?.label} → {b.dropoff?.label}</Text>
        <Muted>{b.itemDescription}{b.fragile ? " · fragile" : ""}</Muted>
        <View style={{ height: 1, backgroundColor: colors.line }} />
        {quote?.lines?.map((l) => (
          <View key={l.label} style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ color: colors.ink2 }}>{l.label}</Text>
            <Text style={{ color: colors.ink2 }}>{birr(l.amount)}</Text>
          </View>
        ))}
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={{ fontWeight: "800", fontSize: 16 }}>Total</Text>
          <Text style={{ fontWeight: "800", fontSize: 16 }}>{quote?.total ? birr(quote.total) : "…"}</Text>
        </View>
      </Card>

      <H2>Who's receiving it?</H2>
      <Field label="Recipient name" value={b.recipientName} onChangeText={(v) => set({ recipientName: v })} placeholder="Full name" />
      <Field label="Recipient phone" value={b.recipientPhone} onChangeText={(v) => set({ recipientPhone: v })} keyboardType="phone-pad" placeholder="09xx xx xx xx" hint="They'll get an SMS with a delivery code to give the rider." />
      <Field label="Note for the rider (optional)" value={b.notes} onChangeText={(v) => set({ notes: v })} placeholder="e.g. call when you arrive" />
      {me && <Muted>Sender: {me.name} · {displayPhone(me.phone)}</Muted>}

      <H2>Payment</H2>
      <View style={{ gap: 8 }}>
        {METHODS.map((m) => {
          const on = b.payment === m.id;
          return (
            <Pressable key={m.id} onPress={() => set({ payment: m.id })} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 16, backgroundColor: colors.card, borderWidth: on ? 2 : 1, borderColor: on ? colors.brand : colors.line }}>
              <Ionicons name={m.icon} size={22} color={on ? colors.brand : colors.ink2} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "700" }}>{m.name}</Text>
                <Text style={{ color: colors.muted, fontSize: 12 }}>{m.sub}</Text>
              </View>
              <Ionicons name={on ? "radio-button-on" : "radio-button-off"} size={20} color={on ? colors.brand : colors.lineStrong} />
            </Pressable>
          );
        })}
      </View>
      <ErrorText>{error}</ErrorText>
      <Button title={b.payment === "cash" ? "Book delivery" : `Book & pay ${quote?.total ? birr(quote.total) : ""}`} onPress={place} loading={placing} disabled={!ready || !me} />
    </ScrollView>
  );
}

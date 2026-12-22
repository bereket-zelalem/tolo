import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MapView, type MapMarker } from "@/components/map-view";
import { Button, Card, ErrorText, Muted, StatusPill, VehicleGlyph } from "@/components/ui";
import { api } from "@/lib/api";
import { birr, dateTime, displayPhone, minutes, STATUS_LABEL, time, VEHICLE_LABEL } from "@/lib/format";
import { colors, shadow } from "@/lib/theme";
import type { CustomerOrder } from "@/lib/types";

const STEPS = ["placed", "assigned", "en_route_pickup", "picked_up", "delivered"] as const;
const STEP_LABEL = ["Booked", "Rider assigned", "Heading to pickup", "Picked up", "Delivered"];

export default function Track() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [events, setEvents] = useState<{ type: string; message: string; createdAt: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api<{ order: CustomerOrder; events: typeof events }>(`/orders/${code}`);
      setOrder(r.order);
      setEvents(r.events);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [code]);

  useFocusEffect(
    useCallback(() => {
      load();
      const t = setInterval(load, 5000);
      return () => clearInterval(t);
    }, [load]),
  );

  if (!order)
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        {error ? <ErrorText>{error}</ErrorText> : <ActivityIndicator color={colors.brand} />}
      </View>
    );

  const markers: MapMarker[] = [
    { id: "a", kind: "pickup", lat: order.pickup.lat, lng: order.pickup.lng },
    { id: "b", kind: "dropoff", lat: order.dropoff.lat, lng: order.dropoff.lng },
  ];
  const live = ["assigned", "en_route_pickup", "picked_up"].includes(order.status);
  if (live && order.driver?.lat && order.driver.lng) markers.push({ id: "d", kind: "driver", lat: order.driver.lat, lng: order.driver.lng });
  const stepIndex = STEPS.indexOf(order.status as (typeof STEPS)[number]);

  const cancel = () =>
    Alert.alert("Cancel this delivery?", order.paymentStatus === "paid" ? "You'll be refunded to your original payment method." : undefined, [
      { text: "Keep it", style: "cancel" },
      {
        text: "Cancel delivery",
        style: "destructive",
        onPress: async () => {
          setBusy(true);
          try {
            await api(`/orders/${order.code}/cancel`, { method: "POST" });
            await load();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        },
      },
    ]);

  const pay = async () => {
    setBusy(true);
    try {
      const r = await api<{ checkoutUrl: string | null }>(`/orders/${order.code}/pay`, { method: "POST" });
      if (r.checkoutUrl) await WebBrowser.openBrowserAsync(r.checkoutUrl);
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ height: "46%" }}>
        <MapView markers={markers} line />
        <SafeAreaView edges={["top"]} style={{ position: "absolute", top: 0, left: 16 }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/(customer)/(tabs)"))} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", ...shadow }}>
            <Ionicons name="arrow-back" size={22} color={colors.ink} />
          </Pressable>
        </SafeAreaView>
      </View>
      <ScrollView style={{ flex: 1, marginTop: -24, backgroundColor: colors.paper, borderTopLeftRadius: 24, borderTopRightRadius: 24 }} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 40 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View>
            <Text style={{ fontSize: 22, fontWeight: "800", color: colors.ink }}>{STATUS_LABEL[order.status]}</Text>
            <Muted>
              {order.code} · {VEHICLE_LABEL[order.vehicleClass]}
              {live ? ` · about ${minutes(order.etaMinutes)}` : ""}
            </Muted>
          </View>
          <StatusPill status={order.status} label={order.paymentStatus === "paid" ? "Paid" : order.paymentMethod === "cash" ? "Cash" : "Unpaid"} />
        </View>

        {order.status !== "cancelled" && order.status !== "pending_payment" && (
          <View style={{ flexDirection: "row", gap: 4 }}>
            {STEPS.map((s, i) => (
              <View key={s} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= stepIndex ? colors.brand : colors.line }} />
            ))}
          </View>
        )}
        {stepIndex >= 0 && <Text style={{ color: colors.ink2 }}>{STEP_LABEL[stepIndex]}</Text>}

        {order.status === "pending_payment" && (
          <Card style={{ gap: 10, backgroundColor: colors.sunSoft, borderColor: "#f3dfa6" }}>
            <Text style={{ fontWeight: "700" }}>Finish paying to send a rider</Text>
            <Button title={`Pay ${birr(order.price)}`} variant="dark" onPress={pay} loading={busy} />
          </Card>
        )}

        {order.driver && live && (
          <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" }}>
              <VehicleGlyph cls={order.vehicleClass} color={colors.brand} size={22} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "700", fontSize: 16 }}>{order.driver.name}</Text>
              <Text style={{ color: colors.muted }}>{order.driver.vehicleModel} · {order.driver.plate}</Text>
            </View>
            <Pressable onPress={() => Linking.openURL(`tel:${order.driver!.phone}`)} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="call" size={20} color="#fff" />
            </Pressable>
          </Card>
        )}

        {order.deliveryCode && !["delivered", "cancelled"].includes(order.status) && (
          <Card style={{ alignItems: "center", gap: 4, backgroundColor: colors.ink, borderColor: colors.ink }}>
            <Text style={{ color: "rgba(255,255,255,.7)", fontSize: 13 }}>Delivery code — give it to the rider at drop-off</Text>
            <Text style={{ color: "#fff", fontSize: 34, fontWeight: "800", letterSpacing: 10 }}>{order.deliveryCode}</Text>
          </Card>
        )}

        {order.status === "delivered" && (
          <Card style={{ gap: 10, alignItems: "center" }}>
            <Text style={{ fontWeight: "700" }}>{order.rating ? "Thanks for rating!" : "How was your rider?"}</Text>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable
                  key={n}
                  disabled={!!order.rating}
                  onPress={async () => {
                    await api(`/orders/${order.code}/rate`, { body: { rating: n } });
                    load();
                  }}
                >
                  <Ionicons name={(order.rating ?? 0) >= n ? "star" : "star-outline"} size={32} color={colors.sun} />
                </Pressable>
              ))}
            </View>
          </Card>
        )}

        <Card style={{ gap: 12 }}>
          <Stop color={colors.brand} letter="A" title={order.pickup.label} sub={order.pickup.details} />
          <Stop color={colors.ink} letter="B" title={order.dropoff.label} sub={`${order.dropoff.details} · ${order.recipientName}, ${displayPhone(order.recipientPhone)}`} />
        </Card>

        <Card style={{ gap: 8 }}>
          {order.priceBreakdown.map((l) => (
            <View key={l.label} style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ color: colors.ink2 }}>{l.label}</Text>
              <Text style={{ color: colors.ink2 }}>{birr(l.amount)}</Text>
            </View>
          ))}
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ fontWeight: "800" }}>Total</Text>
            <Text style={{ fontWeight: "800" }}>{birr(order.price)}</Text>
          </View>
        </Card>

        <View style={{ gap: 8 }}>
          {events
            .slice()
            .reverse()
            .map((e, i) => (
              <View key={i} style={{ flexDirection: "row", gap: 10 }}>
                <Text style={{ width: 48, color: colors.muted, fontSize: 12 }}>{time(e.createdAt)}</Text>
                <Text style={{ flex: 1, color: colors.ink2, fontSize: 13 }}>{e.message}</Text>
              </View>
            ))}
        </View>
        <Muted style={{ fontSize: 12 }}>Booked {dateTime(order.createdAt)}</Muted>
        <ErrorText>{error}</ErrorText>
        {order.direction === "sent" && ["pending_payment", "placed", "assigned"].includes(order.status) && <Button title="Cancel delivery" variant="danger" onPress={cancel} loading={busy} />}
      </ScrollView>
    </View>
  );
}

function Stop({ color, letter, title, sub }: { color: string; letter: string; title: string; sub: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <View style={{ width: 22, height: 22, borderRadius: letter === "A" ? 11 : 6, backgroundColor: color, alignItems: "center", justifyContent: "center", marginTop: 1 }}>
        <Text style={{ color: "#fff", fontSize: 11, fontWeight: "800" }}>{letter}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: "700" }}>{title}</Text>
        <Text style={{ color: colors.muted, fontSize: 13 }}>{sub}</Text>
      </View>
    </View>
  );
}

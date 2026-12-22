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
      <View style={{ height: "55%" }}>
        <MapView markers={markers} line />
        <SafeAreaView edges={["top"]} style={{ position: "absolute", top: 0, left: 16 }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/(customer)/(tabs)"))} style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", ...shadow }}>
            <Ionicons name="arrow-back" size={22} color={colors.ink} />
          </Pressable>
        </SafeAreaView>
      </View>
      <ScrollView style={{ flex: 1, marginTop: -24, backgroundColor: colors.paper, borderTopLeftRadius: 28, borderTopRightRadius: 28 }} contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 40 }}>
        <View style={{ width: 44, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong, alignSelf: "center", marginTop: -6 }} />
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 26, fontWeight: "800", color: colors.ink, letterSpacing: -0.5 }}>{headline(order.status, order.etaMinutes)}</Text>
            <Muted>
              {order.code} · {VEHICLE_LABEL[order.vehicleClass]}
              {live ? ` · ${STATUS_LABEL[order.status]}` : ""}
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

        {order.status === "placed" && (
          <Card style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <ActivityIndicator color={colors.brand} />
            <Text style={{ flex: 1, color: colors.ink2, fontSize: 15 }}>Matching you with the nearest {VEHICLE_LABEL[order.vehicleClass].toLowerCase()} rider…</Text>
          </Card>
        )}

        {order.driver && live && (
          <Card style={{ gap: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontSize: 20, fontWeight: "800", color: colors.brand }}>{order.driver.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}</Text>
                <View style={{ position: "absolute", right: -4, bottom: -4, width: 26, height: 26, borderRadius: 13, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line }}>
                  <VehicleGlyph cls={order.vehicleClass} color={colors.brand} size={14} />
                </View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "800", fontSize: 17 }}>{order.driver.name}</Text>
                <Text style={{ color: colors.muted, fontSize: 14 }}>{order.driver.vehicleModel}</Text>
              </View>
              <View style={{ backgroundColor: colors.sunSoft, borderWidth: 1.5, borderColor: colors.sun, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
                <Text style={{ fontWeight: "800", fontSize: 15, letterSpacing: 0.5 }}>{order.driver.plate}</Text>
              </View>
            </View>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Button title="Call" icon="call" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${order.driver!.phone}`)} />
              <Button title="Message" icon="chatbubble-ellipses-outline" variant="secondary" style={{ flex: 1 }} onPress={() => Linking.openURL(`sms:${order.driver!.phone}`)} />
            </View>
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
          <Stop color={colors.ink} letter="B" title={order.dropoff.label} sub={[order.dropoff.details, `${order.recipientName}, ${displayPhone(order.recipientPhone)}`].filter(Boolean).join(" · ")} />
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
        <Text style={{ fontWeight: "700", fontSize: 15 }}>{title}</Text>
        {!!sub && <Text style={{ color: colors.muted, fontSize: 13 }}>{sub}</Text>}
      </View>
    </View>
  );
}

function headline(status: string, eta: number) {
  switch (status) {
    case "pending_payment":
      return "Waiting for payment";
    case "placed":
      return "Finding a rider";
    case "assigned":
    case "en_route_pickup":
      return "Rider on the way";
    case "picked_up":
      return `Arriving in ${minutes(eta)}`;
    case "delivered":
      return "Delivered";
    case "cancelled":
      return "Cancelled";
    default:
      return STATUS_LABEL[status as keyof typeof STATUS_LABEL] ?? status;
  }
}

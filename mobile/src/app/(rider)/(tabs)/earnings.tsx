import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, H1, Muted } from "@/components/ui";
import { birr, dateTime } from "@/lib/format";
import { useTabSpace } from "@/components/tabs";
import { colors } from "@/lib/theme";
import { useRider } from "@/lib/rider";

export default function Earnings() {
  const { done, today } = useRider();
  const tabSpace = useTabSpace();
  const delivered = done.filter((j) => j.status === "delivered");
  const total = delivered.reduce((s, j) => s + j.price, 0);
  // Fares per day for the last 7 days.
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (6 - i));
    const next = d.getTime() + 86_400_000;
    const sum = delivered.filter((j) => j.deliveredAt && +new Date(j.deliveredAt) >= d.getTime() && +new Date(j.deliveredAt) < next).reduce((s, j) => s + j.price, 0);
    return { label: d.toLocaleDateString("en", { weekday: "short" }).slice(0, 2), sum, today: i === 6 };
  });
  const max = Math.max(1, ...days.map((d) => d.sum));
  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 18, gap: 12, paddingBottom: tabSpace }}>
        <H1>Earnings</H1>
        <Card style={{ backgroundColor: colors.brand, gap: 4, borderRadius: 28, padding: 20 }}>
          <Text style={{ color: "rgba(255,255,255,.8)" }}>Fares today</Text>
          <Text style={{ color: "#fff", fontSize: 32, fontWeight: "800" }}>{birr(today.earnings)}</Text>
          <Text style={{ color: "rgba(255,255,255,.8)" }}>{today.deliveries} deliveries</Text>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, height: 110, marginTop: 14 }}>
            {days.map((d) => (
              <View key={d.label + d.today} style={{ flex: 1, alignItems: "center", gap: 6 }}>
                <View style={{ width: "100%", height: Math.max(4, (d.sum / max) * 80), borderRadius: 6, backgroundColor: d.today ? colors.sun : "rgba(255,255,255,.35)" }} />
                <Text style={{ color: "rgba(255,255,255,.8)", fontSize: 11, fontWeight: "700" }}>{d.label}</Text>
              </View>
            ))}
          </View>
        </Card>
        <Muted>Last {delivered.length} deliveries · {birr(total)} in fares</Muted>
        {delivered.map((j) => (
          <Card key={j.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontWeight: "700" }}>{j.pickup.label} → {j.dropoff.label}</Text>
              <Text style={{ color: colors.muted, fontSize: 12 }}>{j.deliveredAt ? dateTime(j.deliveredAt) : ""} · {j.code}</Text>
            </View>
            <Text style={{ fontWeight: "800" }}>{birr(j.price)}</Text>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

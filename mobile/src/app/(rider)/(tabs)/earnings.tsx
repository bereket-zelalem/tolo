import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, H1, Muted } from "@/components/ui";
import { birr, dateTime } from "@/lib/format";
import { colors } from "@/lib/theme";
import { useRider } from "@/lib/rider";

export default function Earnings() {
  const { done, today } = useRider();
  const delivered = done.filter((j) => j.status === "delivered");
  const total = delivered.reduce((s, j) => s + j.price, 0);
  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <H1>Earnings</H1>
        <Card style={{ backgroundColor: colors.brand, borderColor: colors.brand, gap: 4 }}>
          <Text style={{ color: "rgba(255,255,255,.8)" }}>Fares today</Text>
          <Text style={{ color: "#fff", fontSize: 32, fontWeight: "800" }}>{birr(today.earnings)}</Text>
          <Text style={{ color: "rgba(255,255,255,.8)" }}>{today.deliveries} deliveries</Text>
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

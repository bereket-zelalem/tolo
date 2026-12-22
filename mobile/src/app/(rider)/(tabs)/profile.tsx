import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTabSpace } from "@/components/tabs";
import { Button, Card, Muted, Tap } from "@/components/ui";
import { displayPhone, VEHICLE_LABEL } from "@/lib/format";
import { useRider } from "@/lib/rider";
import { useSession } from "@/lib/session";
import { colors, type } from "@/lib/theme";

const ART: Record<string, number> = {
  bicycle: require("../../../../assets/art/rider-bicycle.webp"),
  motorbike: require("../../../../assets/art/rider-motorbike.webp"),
  car: require("../../../../assets/art/driver-van.webp"),
  truck: require("../../../../assets/art/movers-truck.webp"),
};

export default function Profile() {
  const { driver, today, setOnline } = useRider();
  const { signOut } = useSession();
  const tabSpace = useTabSpace();
  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: tabSpace }}>
        <View style={{ backgroundColor: colors.ink, borderRadius: 28, padding: 20, overflow: "hidden", minHeight: 190 }}>
          {driver && <Image source={ART[driver.vehicleClass]} style={{ position: "absolute", right: -14, bottom: -10, width: 170, height: 170 }} contentFit="contain" />}
          <Text style={{ color: "rgba(255,255,255,.6)", fontSize: 12, fontWeight: "700", letterSpacing: 0.6 }}>TOLO RIDER</Text>
          <Text style={{ color: "#fff", fontSize: 28, fontWeight: "800", letterSpacing: -0.7, marginTop: 4, maxWidth: "62%" }}>{driver?.name ?? "Rider"}</Text>
          <Text style={{ color: "rgba(255,255,255,.7)", marginTop: 4 }}>{driver ? displayPhone(driver.phone) : ""}</Text>
          {driver && (
            <View style={{ alignSelf: "flex-start", marginTop: 16, backgroundColor: colors.sunSoft, borderWidth: 1.5, borderColor: colors.sun, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 5 }}>
              <Text style={{ fontWeight: "800", letterSpacing: 0.5 }}>{driver.plate}</Text>
            </View>
          )}
        </View>

        <View style={{ flexDirection: "row", gap: 10 }}>
          <Card style={{ flex: 1 }}>
            <Text style={type.overline}>TODAY</Text>
            <Text style={[type.title, { marginTop: 4 }]}>{today.deliveries}</Text>
            <Muted>deliveries</Muted>
          </Card>
          <Card style={{ flex: 1 }}>
            <Text style={type.overline}>VEHICLE</Text>
            <Text style={[type.title, { marginTop: 4, fontSize: 18 }]} numberOfLines={1}>
              {driver ? VEHICLE_LABEL[driver.vehicleClass] : ""}
            </Text>
            <Muted>{driver?.vehicleModel}</Muted>
          </Card>
        </View>

        <Text style={[type.overline, { marginTop: 8, marginLeft: 4 }]}>SETTINGS</Text>
        <Card style={{ padding: 0 }}>
          <Tap onPress={() => router.push("/settings")} scale={0.98} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 14, minHeight: 64 }}>
            <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.fill, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="server-outline" size={19} color={colors.ink2} />
            </View>
            <Text style={{ flex: 1, fontSize: 16, fontWeight: "600" }}>Server settings</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Tap>
        </Card>
        <Muted style={{ marginHorizontal: 4 }}>Vehicle or phone details wrong? Dispatch can update them from the fleet page.</Muted>
        <Button
          title="Sign out"
          variant="danger"
          onPress={async () => {
            await setOnline(false).catch(() => {});
            await signOut();
          }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

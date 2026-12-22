import { router } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, H1, Muted, VehicleGlyph } from "@/components/ui";
import { displayPhone, VEHICLE_LABEL } from "@/lib/format";
import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";
import { useRider } from "@/lib/rider";

export default function Profile() {
  const { driver, setOnline } = useRider();
  const { signOut } = useSession();
  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
        <H1>{driver?.name ?? "Rider"}</H1>
        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brandSoft, alignItems: "center", justifyContent: "center" }}>
              <VehicleGlyph cls={driver?.vehicleClass ?? "motorbike"} color={colors.brand} />
            </View>
            <View>
              <Text style={{ fontWeight: "700" }}>{driver ? VEHICLE_LABEL[driver.vehicleClass] : ""}</Text>
              <Muted>{driver?.vehicleModel} · {driver?.plate}</Muted>
            </View>
          </View>
          <Muted>Phone: {driver ? displayPhone(driver.phone) : ""}</Muted>
        </Card>
        <Muted>Vehicle or phone details wrong? Dispatch can update them from the fleet page.</Muted>
        <Button title="Server settings" variant="secondary" onPress={() => router.push("/settings")} />
        <Button
          title="Sign out"
          variant="danger"
          onPress={async () => {
            await setOnline(false).catch(() => {});
            await signOut();
            router.replace("/");
          }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

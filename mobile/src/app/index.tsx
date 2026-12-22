import { Image } from "expo-image";
import { Redirect, router } from "expo-router";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "@/components/ui";
import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";

export default function Welcome() {
  const { ready, mode } = useSession();
  if (!ready)
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.brand }}>
        <ActivityIndicator color="#fff" />
      </View>
    );
  if (mode === "customer") return <Redirect href="/(customer)/(tabs)" />;
  if (mode === "rider") return <Redirect href="/(rider)/(tabs)" />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.brand }}>
      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 24, paddingTop: 12, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: colors.brand, fontWeight: "800", fontSize: 18 }}>T</Text>
          </View>
          <Text style={{ color: "#fff", fontSize: 20, fontWeight: "700" }}>Tolo</Text>
          <Pressable onPress={() => router.push("/settings")} style={{ marginLeft: "auto", padding: 8 }}>
            <Text style={{ color: "rgba(255,255,255,.7)", fontSize: 13 }}>Server</Text>
          </Pressable>
        </View>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <Image source={require("../../assets/art/city.webp")} style={{ position: "absolute", width: "120%", aspectRatio: 720 / 612, bottom: 20, opacity: 0.95 }} contentFit="contain" />
          <Image source={require("../../assets/art/rider-motorbike.webp")} style={{ width: 210, aspectRatio: 566 / 720, marginTop: 40 }} contentFit="contain" />
        </View>
        <View style={{ backgroundColor: colors.paper, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, gap: 12 }}>
          <Text style={{ fontSize: 28, fontWeight: "800", color: colors.ink, letterSpacing: -0.6 }}>Anything, anywhere in Addis.</Text>
          <Text style={{ fontSize: 15, color: colors.muted, lineHeight: 21, marginBottom: 6 }}>
            Parcels by bicycle and motorbike, bulky items by car, house moves by truck. Upfront prices in birr.
          </Text>
          <Button title="Send something" icon="arrow-forward" onPress={() => router.push("/(auth)/phone")} />
          <Button title="I'm a Tolo rider" variant="secondary" onPress={() => router.push("/(auth)/rider")} />
        </View>
      </SafeAreaView>
    </View>
  );
}

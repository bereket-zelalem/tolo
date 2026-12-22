import { Redirect, Stack } from "expo-router";
import { RiderProvider } from "@/lib/rider";
import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";

export default function RiderLayout() {
  const { ready, mode } = useSession();
  if (ready && mode !== "rider") return <Redirect href="/" />;
  return (
    <RiderProvider enabled={mode === "rider"}>
      <Stack screenOptions={{ headerShadowVisible: false, headerStyle: { backgroundColor: colors.paper }, contentStyle: { backgroundColor: colors.paper } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="job/[id]" options={{ headerShown: false }} />
      </Stack>
    </RiderProvider>
  );
}

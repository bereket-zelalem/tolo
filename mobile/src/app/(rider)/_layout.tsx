import { Stack } from "expo-router";
import { RiderProvider } from "@/lib/rider";
import { colors } from "@/lib/theme";

export default function RiderLayout() {
  return (
    <RiderProvider enabled>
      <Stack screenOptions={{ headerShadowVisible: false, headerStyle: { backgroundColor: colors.paper }, contentStyle: { backgroundColor: colors.paper } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="job/[id]" options={{ headerShown: false }} />
      </Stack>
    </RiderProvider>
  );
}

import { Stack } from "expo-router";
import { BookingProvider } from "@/lib/booking";
import { colors } from "@/lib/theme";

export default function CustomerLayout() {
  return (
    <BookingProvider>
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.paper },
          headerTitleStyle: { fontWeight: "800", fontSize: 18 },
          animation: "ios_from_right",
          contentStyle: { backgroundColor: colors.paper },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="book/place" options={{ title: "", animation: "slide_from_bottom" }} />
        <Stack.Screen name="book/pin" options={{ headerShown: false }} />
        <Stack.Screen name="book/details" options={{ title: "Choose a ride" }} />
        <Stack.Screen name="order/[code]" options={{ headerShown: false }} />
      </Stack>
    </BookingProvider>
  );
}

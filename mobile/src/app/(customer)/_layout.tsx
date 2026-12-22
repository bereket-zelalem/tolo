import { Redirect, Stack } from "expo-router";
import { BookingProvider } from "@/lib/booking";
import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";

export default function CustomerLayout() {
  const { ready, mode } = useSession();
  if (ready && mode !== "customer") return <Redirect href="/" />;
  return (
    <BookingProvider>
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.paper },
          headerTitleStyle: { fontWeight: "700" },
          contentStyle: { backgroundColor: colors.paper },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="book/place" options={{ title: "", animation: "slide_from_bottom" }} />
        <Stack.Screen name="book/pin" options={{ headerShown: false }} />
        <Stack.Screen name="book/details" options={{ title: "Your delivery" }} />
        <Stack.Screen name="book/review" options={{ title: "Review & pay" }} />
        <Stack.Screen name="order/[code]" options={{ headerShown: false }} />
      </Stack>
    </BookingProvider>
  );
}

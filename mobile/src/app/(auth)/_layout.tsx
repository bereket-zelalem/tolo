import { Stack } from "expo-router";
import { colors } from "@/lib/theme";

export default function AuthLayout() {
  return <Stack screenOptions={{ headerTitle: "", headerShadowVisible: false, headerStyle: { backgroundColor: colors.paper }, contentStyle: { backgroundColor: colors.paper } }} />;
}

import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/lib/theme";

type Icon = ComponentProps<typeof Ionicons>["name"];

/** Tab icon with a soft pill behind it when selected; filled icon when on, outline when off. */
export function tabIcon(on: Icon, off: Icon) {
  function TabIcon({ focused, color }: { focused: boolean; color: unknown }) {
    return (
      <View style={{ width: 58, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: focused ? colors.brandSoft : "transparent" }}>
        <Ionicons name={focused ? on : off} size={22} color={color as string} />
      </View>
    );
  }
  return TabIcon;
}

export function useTabOptions() {
  const insets = useSafeAreaInsets();
  return {
    headerShown: false,
    tabBarActiveTintColor: colors.brand,
    tabBarInactiveTintColor: colors.muted,
    tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.line, height: 68 + insets.bottom, paddingTop: 8, paddingBottom: insets.bottom + 8 },
    tabBarLabelStyle: { fontSize: 12, fontWeight: "700" as const, marginTop: 2 },
  };
}

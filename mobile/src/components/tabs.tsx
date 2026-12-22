import { Ionicons } from "@expo/vector-icons";
import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/lib/theme";

type Icon = ComponentProps<typeof Ionicons>["name"];

/** Tab icon with a soft pill behind it when selected; filled icon when on, outline when off. */
export function tabIcon(on: Icon, off: Icon) {
  function TabIcon({ focused, color }: { focused: boolean; color: unknown }) {
    return (
      <View style={{ width: 56, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: focused ? colors.brandSoft : "transparent" }}>
        <Ionicons name={focused ? on : off} size={21} color={color as string} />
      </View>
    );
  }
  return TabIcon;
}

function Glass() {
  return (
    <View style={[StyleSheet.absoluteFill, { borderRadius: 32, overflow: "hidden" }]}>
      <BlurView intensity={70} tint="light" experimentalBlurMethod="dimezisBlurView" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(255,255,255,0.72)" }]} />
    </View>
  );
}

/** Space a tab screen leaves at the bottom so content clears the floating tab bar. */
export function useTabSpace() {
  const insets = useSafeAreaInsets();
  return insets.bottom + 96;
}

export function useTabOptions() {
  const insets = useSafeAreaInsets();
  return {
    headerShown: false,
    tabBarActiveTintColor: colors.brand,
    tabBarInactiveTintColor: colors.muted,
    tabBarBackground: Glass,
    tabBarStyle: {
      position: "absolute" as const,
      marginHorizontal: 18,
      bottom: insets.bottom + 10,
      height: 68,
      borderRadius: 32,
      borderTopWidth: 0,
      backgroundColor: "transparent",
      paddingTop: 8,
      paddingBottom: 8,
      shadowColor: "#000",
      shadowOpacity: 0.12,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 8 },
      elevation: 10,
    },
    tabBarLabelStyle: { fontSize: 11, fontWeight: "700" as const, marginTop: 2 },
  };
}

export const tabListeners = { tabPress: () => void Haptics.selectionAsync().catch(() => {}) };

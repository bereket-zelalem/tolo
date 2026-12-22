import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRef, useState, type ComponentProps, type ReactNode } from "react";
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { colors, radius, shadow, type } from "@/lib/theme";

export type IconName = ComponentProps<typeof Ionicons>["name"];

const OUTER_KEYS = ["flex", "flexGrow", "flexShrink", "flexBasis", "width", "alignSelf", "margin", "marginTop", "marginBottom", "marginLeft", "marginRight", "marginHorizontal", "marginVertical", "position", "top", "left", "right", "bottom", "zIndex"] as const;

/** Pressable that springs down a little and gives a light haptic tick, like iOS controls. */
export function Tap({
  children,
  onPress,
  disabled,
  style,
  scale = 0.97,
  haptic = "select",
  hitSlop,
}: {
  children: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  scale?: number;
  haptic?: "select" | "light" | "medium" | "none";
  hitSlop?: number;
}) {
  const v = useRef(new Animated.Value(1)).current;
  // Layout props size the touch target; the rest styles the animated surface inside it.
  const flat = (StyleSheet.flatten(style) ?? {}) as ViewStyle & Record<string, unknown>;
  const outer: ViewStyle = {};
  const inner: Record<string, unknown> = { ...flat };
  for (const k of OUTER_KEYS) {
    if (flat[k] !== undefined) {
      (outer as Record<string, unknown>)[k] = flat[k];
      delete inner[k];
    }
  }
  if (outer.flex !== undefined || outer.flexGrow !== undefined) inner.flex = 1;
  if (outer.width !== undefined) inner.width = "100%";
  const to = (n: number) => Animated.spring(v, { toValue: n, useNativeDriver: true, speed: 40, bounciness: n === 1 ? 8 : 0 }).start();
  return (
    <Pressable
      disabled={disabled}
      hitSlop={hitSlop}
      style={outer}
      onPressIn={() => {
        to(scale);
        if (haptic === "select") Haptics.selectionAsync().catch(() => {});
        else if (haptic !== "none") Haptics.impactAsync(haptic === "medium" ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      }}
      onPressOut={() => to(1)}
      onPress={onPress}
    >
      <Animated.View style={[inner as ViewStyle, { transform: [{ scale: v }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Button({
  title,
  onPress,
  variant = "primary",
  icon,
  loading,
  disabled,
  style,
}: {
  title: string;
  onPress?: () => void;
  variant?: "primary" | "secondary" | "dark" | "danger" | "sun";
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const bg = { primary: colors.brand, secondary: colors.card, dark: colors.ink, danger: colors.dangerSoft, sun: colors.sun }[variant];
  const fg = { primary: "#fff", secondary: colors.ink, dark: "#fff", danger: colors.danger, sun: colors.ink }[variant];
  const raised = variant === "primary" || variant === "dark" || variant === "sun";
  return (
    <Tap
      onPress={onPress}
      disabled={disabled || loading}
      haptic="light"
      style={[
        styles.btn,
        { backgroundColor: bg, opacity: disabled ? 0.4 : 1 },
        raised && !disabled ? { shadowColor: bg, shadowOpacity: 0.28, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3 } : null,
        variant === "secondary" && { borderWidth: 1, borderColor: colors.line },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          <Text style={[styles.btnText, { color: fg }]}>{title}</Text>
          {icon && <Ionicons name={icon} size={18} color={fg} />}
        </>
      )}
    </Tap>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress)
    return (
      <Tap onPress={onPress} scale={0.98} style={[styles.card, style]}>
        {children}
      </Tap>
    );
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Large iOS-style screen title. */
export function LargeTitle({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <View style={{ gap: 2, marginBottom: 6 }}>
      <Text style={type.largeTitle}>{children}</Text>
      {sub ? <Text style={type.caption}>{sub}</Text> : null}
    </View>
  );
}

export function Field({ label, error, hint, ...props }: TextInputProps & { label?: string; error?: string | null; hint?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label && <Text style={styles.label}>{label}</Text>}
      <TextInput
        placeholderTextColor={colors.muted}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[styles.input, focused && { borderColor: colors.brand, backgroundColor: colors.card }, error ? { borderColor: colors.danger } : null, props.style]}
      />
      {error ? <Text style={{ color: colors.danger, fontSize: 12 }}>{error}</Text> : hint ? <Text style={{ color: colors.muted, fontSize: 12 }}>{hint}</Text> : null}
    </View>
  );
}

export function H1({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[type.largeTitle, style]}>{children}</Text>;
}
export function H2({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[type.headline, { fontSize: 19 }, style]}>{children}</Text>;
}
export function Muted({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[{ fontSize: 14, color: colors.muted, lineHeight: 20 }, style]}>{children}</Text>;
}

const TONE: Record<string, [string, string]> = {
  pending_payment: [colors.sunSoft, "#8a5a00"],
  placed: [colors.sunSoft, "#8a5a00"],
  assigned: [colors.infoSoft, colors.info],
  en_route_pickup: [colors.infoSoft, colors.info],
  picked_up: [colors.brandSoft, colors.brandInk],
  delivered: [colors.brandSoft, colors.brandInk],
  cancelled: ["#eeeeee", colors.muted],
};
export function StatusPill({ status, label }: { status: string; label: string }) {
  const [bg, fg] = TONE[status] ?? ["#eee", colors.ink];
  return (
    <View style={{ backgroundColor: bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: "flex-start" }}>
      <Text style={{ color: fg, fontSize: 12, fontWeight: "600" }}>{label}</Text>
    </View>
  );
}

export function VehicleGlyph({ cls, size = 20, color = colors.ink }: { cls: string; size?: number; color?: string }) {
  const name: IconName = cls === "bicycle" ? "bicycle" : cls === "motorbike" ? "speedometer-outline" : cls === "car" ? "car-outline" : "bus-outline";
  return <Ionicons name={name} size={size} color={color} />;
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <View style={{ backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: 12 }}>
      <Text style={{ color: colors.danger, fontSize: 14 }}>{children}</Text>
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap: 10 }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  btn: { height: 56, borderRadius: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 20 },
  btnText: { fontSize: 17, fontWeight: "700", letterSpacing: -0.2 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, ...shadow, shadowOpacity: 0.06 },
  label: { fontSize: 13, fontWeight: "600", color: colors.ink2 },
  input: { height: 54, borderRadius: radius.md, borderWidth: 1.5, borderColor: "transparent", backgroundColor: colors.fill, paddingHorizontal: 16, fontSize: 16, color: colors.ink },
});

/** Tolo mark: a lowercase t drawn as a route, ending at the drop-off. */
export function Logo({ size = 34, light, word = true }: { size?: number; light?: boolean; word?: boolean }) {
  const bg = light ? "#fff" : colors.brand;
  const fg = light ? colors.brand : "#fff";
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Rect width={64} height={64} rx={18} fill={bg} />
        <Path d="M25 13v25a11 11 0 0 0 11 11h1" fill="none" stroke={fg} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
        <Path d="M15 25h22" fill="none" stroke={fg} strokeWidth={8} strokeLinecap="round" />
        <Circle cx={49.5} cy={49} r={5.5} fill={colors.sun} />
      </Svg>
      {word && <Text style={{ fontSize: size * 0.62, fontWeight: "800", letterSpacing: -0.6, color: light ? "#fff" : colors.ink }}>tolo</Text>}
    </View>
  );
}

import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps, ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { colors, radius, shadow } from "@/lib/theme";

export type IconName = ComponentProps<typeof Ionicons>["name"];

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
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        variant === "secondary" && { borderWidth: 1, borderColor: colors.lineStrong },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          <Text style={[styles.btnText, { color: fg }]}>{title}</Text>
          {icon && <Ionicons name={icon} size={18} color={fg} />}
        </>
      )}
    </Pressable>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress)
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }, style]}>
        {children}
      </Pressable>
    );
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Field({ label, error, hint, ...props }: TextInputProps & { label?: string; error?: string | null; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {label && <Text style={styles.label}>{label}</Text>}
      <TextInput placeholderTextColor={colors.muted} {...props} style={[styles.input, error ? { borderColor: colors.danger } : null, props.style]} />
      {error ? <Text style={{ color: colors.danger, fontSize: 12 }}>{error}</Text> : hint ? <Text style={{ color: colors.muted, fontSize: 12 }}>{hint}</Text> : null}
    </View>
  );
}

export function H1({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[{ fontSize: 26, fontWeight: "700", color: colors.ink, letterSpacing: -0.5 }, style]}>{children}</Text>;
}
export function H2({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[{ fontSize: 17, fontWeight: "700", color: colors.ink }, style]}>{children}</Text>;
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
  btn: { height: 56, borderRadius: radius.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 18 },
  btnText: { fontSize: 17, fontWeight: "700" },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, borderWidth: 1, borderColor: colors.line, ...shadow, shadowOpacity: 0.04 },
  label: { fontSize: 13, fontWeight: "600", color: colors.ink2 },
  input: { height: 54, borderRadius: radius.md, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.card, paddingHorizontal: 14, fontSize: 16, color: colors.ink },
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

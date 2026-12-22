import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { MapView, type MapHandle } from "@/components/map-view";
import { Button, ErrorText, Field } from "@/components/ui";
import { api } from "@/lib/api";
import { useBooking } from "@/lib/booking";
import { ADDIS_CENTER } from "@/lib/format";
import { currentPosition, describe } from "@/lib/location";
import { colors, shadow } from "@/lib/theme";

/** Ride-hailing style: the pin stays in the middle, the map moves under it. */
export default function PinScreen() {
  const p = useLocalSearchParams<{ which: "pickup" | "dropoff"; mode?: string; lat?: string; lng?: string; label?: string; context?: string }>();
  const { b, set } = useBooking();
  const map = useRef<MapHandle>(null);
  const start = p.lat ? { lat: Number(p.lat), lng: Number(p.lng) } : ADDIS_CENTER;
  const [center, setCenter] = useState(start);
  const [label, setLabel] = useState(p.label ?? "");
  const [context, setContext] = useState(p.context ?? "");
  const [moving, setMoving] = useState(false);
  const [resolving, setResolving] = useState(!p.label);
  const [tag, setTag] = useState("home");
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const seq = useRef(0);
  const saveMode = p.mode === "save";

  const resolve = async (lat: number, lng: number) => {
    const n = ++seq.current;
    setResolving(true);
    const d = await describe(lat, lng);
    if (n !== seq.current) return;
    setLabel(d.name);
    setContext(d.context);
    setResolving(false);
  };

  // Name the starting point straight away; the map doesn't report its first position.
  useEffect(() => {
    if (!p.label) resolve(start.lat, start.lng);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const confirm = async () => {
    const spot = { label, context, lat: center.lat, lng: center.lng, details };
    if (saveMode) {
      setSaving(true);
      try {
        await api("/places", { body: { tag, label, context, details, lat: center.lat, lng: center.lng } });
        router.back();
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setSaving(false);
      }
      return;
    }
    set(p.which === "pickup" ? { pickup: spot } : { dropoff: spot });
    if (p.which === "dropoff" || b.dropoff) router.replace("/(customer)/book/details");
    else router.back();
  };

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={map}
        initial={{ ...start, zoom: 17 }}
        fit={false}
        onMoveStart={() => setMoving(true)}
        onMoveEnd={(c) => {
          setMoving(false);
          if (!c.user) return;
          setCenter({ lat: c.lat, lng: c.lng });
          resolve(c.lat, c.lng);
        }}
      />
      {/* Fixed centre pin */}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, alignItems: "center", justifyContent: "center" }}>
        <View style={{ transform: [{ translateY: moving ? -34 : -24 }], alignItems: "center" }}>
          <Svg width={44} height={56} viewBox="0 0 28 36">
            <Path d="M14 35s12-11.2 12-21A12 12 0 0 0 2 14c0 9.8 12 21 12 21z" fill={p.which === "dropoff" ? colors.ink : colors.brand} stroke="#fff" strokeWidth={2} />
            <Circle cx={14} cy={14} r={4.5} fill="#fff" />
          </Svg>
        </View>
        <View style={{ width: moving ? 16 : 10, height: 5, borderRadius: 3, backgroundColor: "rgba(0,0,0,.25)", marginTop: -22 }} />
      </View>

      <SafeAreaView edges={["top"]} style={{ position: "absolute", top: 0, left: 16, right: 16, flexDirection: "row", gap: 10 }}>
        <Pressable onPress={() => router.back()} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", ...shadow }}>
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <View style={{ flex: 1, backgroundColor: colors.ink, borderRadius: 22, paddingHorizontal: 16, justifyContent: "center" }}>
          <Text numberOfLines={1} style={{ color: "#fff", fontWeight: "600" }}>
            {moving ? "Release to set the spot" : saveMode ? "Move the map to your place" : p.which === "pickup" ? "Move the map to the pickup gate" : "Move the map to the drop-off gate"}
          </Text>
        </View>
      </SafeAreaView>

      <Pressable
        onPress={async () => {
          const pos = await currentPosition();
          if ("error" in pos) return setError(pos.error);
          map.current?.flyTo(pos.lat, pos.lng, 17);
        }}
        style={{ position: "absolute", right: 16, bottom: saveMode ? 330 : 250, width: 46, height: 46, borderRadius: 23, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", ...shadow }}
      >
        <Ionicons name="locate" size={22} color={colors.ink} />
      </Pressable>

      <SafeAreaView edges={["bottom"]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.paper, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, gap: 12, ...shadow }}>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <Ionicons name="location" size={22} color={p.which === "dropoff" ? colors.ink : colors.brand} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: "700", color: colors.ink }}>{resolving ? "Finding address…" : label || "Pinned location"}</Text>
            <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 13 }}>{context || "Addis Ababa"}</Text>
          </View>
        </View>
        {saveMode && (
          <View style={{ flexDirection: "row", gap: 8 }}>
            {["home", "work", "shop"].map((t) => (
              <Pressable key={t} onPress={() => setTag(t)} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: tag === t ? colors.ink : colors.card, borderWidth: 1, borderColor: tag === t ? colors.ink : colors.lineStrong }}>
                <Text style={{ color: tag === t ? "#fff" : colors.ink, fontWeight: "600", textTransform: "capitalize" }}>{t}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {saveMode && <Field value={details} onChangeText={setDetails} placeholder="Landmark — e.g. blue gate, 3rd floor" />}
        <ErrorText>{error}</ErrorText>
        <Button title={saveMode ? "Save place" : p.which === "pickup" ? "Confirm pickup" : "Confirm drop-off"} onPress={confirm} disabled={moving || resolving} loading={saving} />
      </SafeAreaView>
    </View>
  );
}

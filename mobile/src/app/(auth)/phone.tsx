import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { Button, ErrorText, Field, H1, Muted } from "@/components/ui";
import { api } from "@/lib/api";
import { colors } from "@/lib/theme";

export default function PhoneScreen() {
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api<{ phone: string; demoCode?: string }>("/auth/code", { body: { phone } });
      router.push({ pathname: "/(auth)/code", params: { phone: res.phone, demo: res.demoCode ?? "" } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 24, gap: 18 }} keyboardShouldPersistTaps="handled">
        <H1>What's your number?</H1>
        <Muted>We'll text you a 4-digit code. No password, no forms.</Muted>
        <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-end" }}>
          <View style={{ height: 50, borderRadius: 14, borderWidth: 1, borderColor: colors.lineStrong, paddingHorizontal: 14, justifyContent: "center", backgroundColor: colors.card }}>
            <Text style={{ fontSize: 16 }}>🇪🇹 +251</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Field value={phone} onChangeText={setPhone} placeholder="9xx xx xx xx" keyboardType="phone-pad" autoFocus onSubmitEditing={submit} />
          </View>
        </View>
        <ErrorText>{error}</ErrorText>
        <Button title="Send code" onPress={submit} loading={loading} disabled={phone.replace(/\D/g, "").length < 9} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

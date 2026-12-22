import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import { Button, ErrorText, Field, H1, Muted } from "@/components/ui";
import { api } from "@/lib/api";
import { displayPhone } from "@/lib/format";
import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";

export default function CodeScreen() {
  const { phone, demo } = useLocalSearchParams<{ phone: string; demo?: string }>();
  const { signIn } = useSession();
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"code" | "name">("code");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const verify = async (value: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api<{ token: string; customer: { name: string } }>("/auth/verify", { body: { phone, code: value } });
      await signIn(res.token, "customer");
      if (!res.customer.name) setStep("name");
      else router.replace("/(customer)/(tabs)");
    } catch (e) {
      setError((e as Error).message);
      setCode("");
    } finally {
      setLoading(false);
    }
  };

  const saveName = async () => {
    setLoading(true);
    try {
      await api("/me", { method: "PATCH", body: { name } });
      router.replace("/(customer)/(tabs)");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  if (step === "name")
    return (
      <ScrollView contentContainerStyle={{ padding: 24, gap: 18 }} keyboardShouldPersistTaps="handled">
        <H1>Nice to meet you</H1>
        <Muted>What should riders call you?</Muted>
        <Field value={name} onChangeText={setName} placeholder="Full name" autoFocus autoComplete="name" />
        <ErrorText>{error}</ErrorText>
        <Button title="Continue" onPress={saveName} loading={loading} disabled={name.trim().length < 2} />
      </ScrollView>
    );

  return (
    <ScrollView contentContainerStyle={{ padding: 24, gap: 18 }} keyboardShouldPersistTaps="handled">
      <H1>Enter the code</H1>
      <Muted>Sent by SMS to {displayPhone(phone ?? "")}</Muted>
      <View>
        <TextInput
          value={code}
          onChangeText={(v) => {
            const d = v.replace(/\D/g, "").slice(0, 4);
            setCode(d);
            if (d.length === 4) verify(d);
          }}
          keyboardType="number-pad"
          autoFocus
          maxLength={4}
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          style={{ position: "absolute", opacity: 0.01, height: 64, width: "100%", zIndex: 2 }}
        />
        <View style={{ flexDirection: "row", gap: 12, justifyContent: "center" }}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={{ width: 62, height: 64, borderRadius: 16, borderWidth: 1.5, borderColor: code.length === i ? colors.brand : colors.lineStrong, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontSize: 28, fontWeight: "700", color: colors.ink }}>{code[i] ?? ""}</Text>
            </View>
          ))}
        </View>
      </View>
      {!!demo && (
        <View style={{ backgroundColor: colors.sunSoft, borderRadius: 14, padding: 12 }}>
          <Text style={{ color: colors.ink2 }}>Demo server: your code is <Text style={{ fontWeight: "800" }}>{demo}</Text></Text>
        </View>
      )}
      <ErrorText>{error}</ErrorText>
      <Button title="Verify" onPress={() => verify(code)} loading={loading} disabled={code.length < 4} />
    </ScrollView>
  );
}

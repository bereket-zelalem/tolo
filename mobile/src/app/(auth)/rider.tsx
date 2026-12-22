import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView } from "react-native";
import { Button, ErrorText, Field, H1, Muted } from "@/components/ui";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";

export default function RiderLogin() {
  const { signIn } = useSession();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api<{ token: string }>("/rider/login", { body: { login, password } });
      await signIn(res.token, "rider");
      router.replace("/(rider)/(tabs)");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 24, gap: 16 }} keyboardShouldPersistTaps="handled">
      <Image source={require("../../../assets/art/rider-bicycle.webp")} style={{ width: 120, aspectRatio: 494 / 720, alignSelf: "center" }} contentFit="contain" />
      <H1>Rider sign-in</H1>
      <Muted>Use the phone number and password dispatch gave you.</Muted>
      <Field label="Phone number" value={login} onChangeText={setLogin} keyboardType="phone-pad" placeholder="09xx xx xx xx" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry onSubmitEditing={submit} />
      <ErrorText>{error}</ErrorText>
      <Button title="Sign in" onPress={submit} loading={loading} disabled={!login || !password} />
    </ScrollView>
  );
}

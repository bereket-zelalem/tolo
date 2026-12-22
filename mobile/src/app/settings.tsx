import { router, Stack } from "expo-router";
import { useState } from "react";
import { ScrollView } from "react-native";
import { Button, Field, H1, Muted } from "@/components/ui";
import { apiBase, setApiBase } from "@/lib/api";

/** Point the app at a different Tolo server (staging, a laptop on the LAN, production). */
export default function Settings() {
  const [url, setUrl] = useState(apiBase());
  return (
    <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 60, gap: 16 }}>
      <Stack.Screen options={{ headerShown: false }} />
      <H1>Server</H1>
      <Muted>The Tolo server this app talks to. Over USB with `adb reverse tcp:3000 tcp:3000`, keep http://localhost:3000.</Muted>
      <Field value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
      <Button
        title="Save"
        onPress={async () => {
          await setApiBase(url);
          router.back();
        }}
      />
    </ScrollView>
  );
}

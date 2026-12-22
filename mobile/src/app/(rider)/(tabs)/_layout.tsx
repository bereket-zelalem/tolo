import { Tabs } from "expo-router/tabs";
import { tabIcon, tabListeners, useTabOptions } from "@/components/tabs";

export default function RiderTabs() {
  const options = useTabOptions();
  return (
    <Tabs screenOptions={options} screenListeners={tabListeners}>
      <Tabs.Screen name="index" options={{ title: "Drive", tabBarIcon: tabIcon("flash", "flash-outline") }} />
      <Tabs.Screen name="earnings" options={{ title: "Earnings", tabBarIcon: tabIcon("wallet", "wallet-outline") }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: tabIcon("person", "person-outline") }} />
    </Tabs>
  );
}

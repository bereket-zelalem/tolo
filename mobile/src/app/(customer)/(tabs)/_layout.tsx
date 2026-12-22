import { Tabs } from "expo-router/tabs";
import { tabIcon, tabListeners, useTabOptions } from "@/components/tabs";

export default function CustomerTabs() {
  const options = useTabOptions();
  return (
    <Tabs screenOptions={options} screenListeners={tabListeners}>
      <Tabs.Screen name="index" options={{ title: "Send", tabBarIcon: tabIcon("navigate", "navigate-outline") }} />
      <Tabs.Screen name="orders" options={{ title: "Orders", tabBarIcon: tabIcon("receipt", "receipt-outline") }} />
      <Tabs.Screen name="account" options={{ title: "Account", tabBarIcon: tabIcon("person-circle", "person-circle-outline") }} />
    </Tabs>
  );
}

import { Tabs } from "expo-router/js-tabs";
import { OfflineBar } from "../../../features/offline/offline-bar.tsx";
import { DemoBar } from "../../../features/session/demo-bar.tsx";
import { BottomBar } from "../../../components/bottom-bar.tsx";

// Expo Router shows only pages that are named here.
const screens = ["home", "todos", "calendar", "projects", "habits", "add", "groups", "money"];

export default function TabsLayout() {
  return (
    <Tabs tabBar={() => (
        <>
          <OfflineBar />
          <DemoBar />
          <BottomBar />
        </>
      )} screenOptions={{ headerShown: false }} backBehavior="history">
      {screens.map((name) => (
        <Tabs.Screen key={name} name={name} />
      ))}
    </Tabs>
  );
}

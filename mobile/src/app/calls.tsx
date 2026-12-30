import { useEffect, useState } from "react";
import { ScrollView, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { callsWorkHere, prepareCalls } from "../features/calls/calls.ts";

export default function CallsScreen() {
  const [state, setState] = useState<"preparing" | "ready" | "failed">("preparing");

  useEffect(() => {
    prepareCalls().then(
      () => setState("ready"),
      () => setState("failed"),
    );
  }, []);

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView contentContainerClassName="grow gap-4 p-6">
        <Text accessibilityRole="header" className="font-bold text-3xl text-text">
          Calls
        </Text>
        <Text className="font-sans text-lg text-text">{callsWorkHere() ? messages[state] : messages.expoGo}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const messages = {
  expoGo: "Calls need the installed app. You have opened Life Pulse in Expo Go, and Expo Go cannot make calls. Everything else works here.",
  preparing: "Getting sound and video ready...",
  ready: "Sound and video are ready on this phone. You can call a group as soon as groups are built.",
  failed: "Sound and video could not start on this phone.",
};

import Constants from "expo-constants";
import { Link } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { callsWorkHere } from "../features/calls/calls.ts";
import { sendTestReminder } from "../features/notifications/reminders.ts";
import { usePushState, type PushState } from "../features/notifications/use-push-state.ts";

// GitHub Actions gives each build a key, and its tests look for it here.
const buildKey = process.env.EXPO_PUBLIC_BUILD_KEY;
const version = `Version ${Constants.expoConfig?.version ?? "unknown"}${buildKey ? `, build ${buildKey}` : ""}`;

/** Shows what this phone can do, because Expo Go and the installed app are not the same. */
export default function PhoneScreen() {
  const push = usePushState();
  const [reminder, setReminder] = useState<keyof typeof reminderMessages>("ask");

  const testReminder = () => {
    sendTestReminder().then(setReminder, () => setReminder("failed"));
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView contentContainerClassName="grow gap-6 p-6">
        <Text accessibilityRole="header" className="font-bold text-3xl text-text">
          What works on this phone
        </Text>
        <Part title="Reminders" text={reminderMessages[reminder]}>
          <Pressable
            accessibilityRole="button"
            onPress={reminder === "not-allowed" ? () => void Linking.openSettings() : testReminder}
            className="min-h-touch items-center justify-center self-start rounded-full bg-text px-6 active:opacity-80"
          >
            <Text className="font-semibold text-base text-background">
              {reminder === "not-allowed" ? "Open the phone settings" : "Send a test reminder"}
            </Text>
          </Pressable>
        </Part>
        <Part title="Push messages" text={pushMessages[push]} />
        <Part title="Calls" text={callsWorkHere() ? "Can run in this app." : "Need the installed app."}>
          <Link href="/calls" className="py-2 font-semibold text-base text-text underline">
            Open calls
          </Link>
        </Part>
        <Text className="font-sans text-base text-quiet-text">{version}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Part({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <View className="gap-2 border-b border-line pb-6">
      <Text accessibilityRole="header" className="font-semibold text-xl text-text">
        {title}
      </Text>
      <Text accessibilityLiveRegion="polite" className="font-sans text-base text-quiet-text">
        {text}
      </Text>
      {children}
    </View>
  );
}

const reminderMessages = {
  ask: "The phone makes them itself, also without internet.",
  planned: "It comes in a few seconds. You can also close the app and wait.",
  "not-allowed": "Notifications are off for this app. You can turn them on in the phone settings.",
  failed: "The reminder could not be made on this phone.",
};

const pushMessages: Record<PushState, string> = {
  asking: "Asking the phone...",
  ready: "This phone can get push messages.",
  "not-set-up": "Not set up in this version of the app.",
  "needs-installed-app": "Need the installed app. Expo Go cannot get them.",
};

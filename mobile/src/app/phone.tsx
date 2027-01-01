import type { ReactNode } from "react";
import { useState } from "react";
import { Linking, View } from "react-native";
import { AppText } from "../components/app-text.tsx";
import { Button } from "../components/button.tsx";
import { PageHeader } from "../components/page-header.tsx";
import { Page } from "../components/page.tsx";
import { TextLink } from "../components/text-link.tsx";
import { callsWorkHere } from "../features/calls/calls.ts";
import { sendTestReminder } from "../features/notifications/reminders.ts";
import { phone } from "../features/offline/phone.ts";
import { ServerBlock } from "../features/server/server-block.tsx";
import { usePushState, type PushState } from "../features/notifications/use-push-state.ts";
import { appVersion, buildKey } from "../version.ts";

/** Shows what this phone can do, because Expo Go and the installed app are not the same. */
export default function PhoneScreen() {
  const push = usePushState();
  const [plans] = useState(() => phone.describe());
  const [reminder, setReminder] = useState<keyof typeof reminderMessages>("ask");

  const testReminder = () => {
    sendTestReminder().then(setReminder, () => setReminder("failed"));
  };

  return (
    <Page header={<PageHeader title="What works on this phone" color="habits" withBack backTo="/" />}>
      <ServerBlock />
      <Part title="Reminders" text={reminderMessages[reminder]}>
        {reminder === "not-allowed" ? (
          <Button title="Open the phone settings" onPress={() => void Linking.openSettings()} className="self-start" />
        ) : (
          <Button title="Send a test reminder" onPress={testReminder} className="self-start" />
        )}
      </Part>
      {plans && <Part title="Your plans" text={plans} />}
      <Part title="Push messages" text={pushMessages[push]} />
      <Part title="Calls" text={callsWorkHere() ? "Can run in this app." : "Need the installed app."}>
        <TextLink href="/calls" title="Open calls" />
      </Part>
      <AppText color="quiet" className="px-1 pt-2 text-sm">
        {`Version ${appVersion}${buildKey ? `, build ${buildKey}` : ""}`}
      </AppText>
    </Page>
  );
}

function Part({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <View className="gap-2 border-b border-line px-1 pt-2 pb-4">
      <AppText accessibilityRole="header" weight="semibold" className="text-xl">
        {title}
      </AppText>
      <AppText accessibilityLiveRegion="polite" color="quiet">
        {text}
      </AppText>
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

import { accountTexts } from "@life-pulse/shared";
import { Redirect, useRouter } from "expo-router";
import { Flame } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppText } from "../components/app-text.tsx";
import { Block } from "../components/block.tsx";
import { Button } from "../components/button.tsx";
import { Icon } from "../components/icon.tsx";
import { Logo } from "../components/logo.tsx";
import { Notice } from "../components/notice.tsx";
import { SideBySide } from "../components/side-by-side.tsx";
import { TextLink } from "../components/text-link.tsx";
import { safeStore } from "../features/session/safe-store.ts";
import { TryDemo } from "../features/session/try-demo.tsx";
import { WaitingNotice } from "../features/session/waiting-notice.tsx";
import { useFarewell } from "../features/session/use-session.ts";

export default function WelcomeScreen() {
  const router = useRouter();
  const farewell = useFarewell();
  // Whoever has used the app before goes on where the day is, and not at the start.
  const [hasSession] = useState(() => safeStore.read("session") !== null);
  if (hasSession) return <Redirect href="/home" />;

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView contentContainerClassName="grow gap-2.5 p-3.5">
        <Block color="todos" className="min-h-60 grow items-center justify-center">
          <Logo height={140} />
        </Block>
        <View className="flex-row gap-2.5" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Block color="habits" className="h-28 flex-1 items-center justify-center">
            <Icon icon={Flame} size={44} color="onBlock" />
          </Block>
          <Block color="money" className="h-28 flex-1 items-center justify-center">
            <AppText maxFontSizeMultiplier={1.2} weight="semibold" color="block" className="text-6xl">
              ৳
            </AppText>
          </Block>
        </View>
        <View className="gap-3 px-2 pt-3">
          {farewell && <Notice>{farewell}</Notice>}
          <WaitingNotice />
          <AppText maxFontSizeMultiplier={1.6} accessibilityRole="header" weight="semibold" className="text-5xl">
            Life Pulse
          </AppText>
          <AppText color="quiet" className="text-lg">
            {accountTexts.tagline}
          </AppText>
          <TryDemo />
          <SideBySide>
            <Button title="Sign up" role="link" look="groups" onPress={() => router.push("/signup")} className="min-h-14" />
            <Button title="Log in" role="link" look="quiet" onPress={() => router.push("/login")} className="min-h-14" />
          </SideBySide>
          <View className="items-center">
            <TextLink href="/phone" title="What works on this phone" />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

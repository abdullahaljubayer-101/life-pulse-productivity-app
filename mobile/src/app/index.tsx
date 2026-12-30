import { useRouter } from "expo-router";
import { Flame } from "lucide-react-native";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppText } from "../components/app-text.tsx";
import { Block } from "../components/block.tsx";
import { Button } from "../components/button.tsx";
import { Icon } from "../components/icon.tsx";
import { Logo } from "../components/logo.tsx";

export default function WelcomeScreen() {
  const router = useRouter();
  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView contentContainerClassName="grow gap-2.5 p-3.5">
        <Block color="todos" className="min-h-72 grow items-center justify-center">
          <Logo height={140} />
        </Block>
        <View className="flex-row gap-2.5" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Block color="habits" className="h-32 flex-1 items-center justify-center">
            <Icon icon={Flame} size={44} color="onBlock" />
          </Block>
          <Block color="money" className="h-32 flex-1 items-center justify-center">
            <AppText maxFontSizeMultiplier={1.2} weight="semibold" color="block" className="text-6xl">
              ৳
            </AppText>
          </Block>
        </View>
        <View className="gap-3 px-2 pt-4 pb-2">
          <AppText accessibilityRole="header" weight="semibold" className="text-5xl">
            Life Pulse
          </AppText>
          <AppText color="quiet" className="text-lg">
            To-dos, money, habits and group plans in one app.
          </AppText>
          <Button title="Look around" role="link" onPress={() => router.replace("/home")} className="mt-1 min-h-14" />
          <AppText color="quiet" className="text-center text-sm">
            The new version is being built. Accounts and the demo are not ready yet.
          </AppText>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

import { accountTexts } from "@life-pulse/shared";
import { View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { LogOutButton } from "./log-out-button.tsx";
import { useProfile } from "./use-session.ts";

/** Above the bottom bar in the demo, so nobody takes it for a real account. */
export function DemoBar() {
  const { demo, timeZone } = useProfile();
  if (!demo) return null;
  return (
    <View className="flex-row flex-wrap items-center gap-x-4 gap-y-2 bg-text px-5 py-2">
      {/* The bar is on every page, so with very big letters it must leave room. The settings say the same in full size. */}
      <AppText maxFontSizeMultiplier={1.4} color="inverse" className="min-w-36 flex-1 text-sm">
        {accountTexts.demoEnds(demo.endsAt, timeZone)}
      </AppText>
      <LogOutButton look="inverted" className="px-4 py-1" />
    </View>
  );
}

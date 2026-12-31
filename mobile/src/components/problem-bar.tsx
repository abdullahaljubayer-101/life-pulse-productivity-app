import { X } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useProblem } from "../api/quick-changes.ts";
import { AppText } from "./app-text.tsx";
import { Icon } from "./icon.tsx";

/** Says that a quick change was not saved, on whatever page somebody is by then. */
export function ProblemBar() {
  const { problem, close } = useProblem();
  const { bottom } = useSafeAreaInsets();
  if (!problem) return null;
  return (
    // High enough for the bottom bar, which is not on every page.
    <View className="absolute inset-x-4 flex-row items-center gap-2 rounded-block bg-error py-2 pr-2 pl-5" style={{ bottom: bottom + 84 }}>
      <AppText accessibilityRole="alert" accessibilityLiveRegion="assertive" weight="medium" color="inverse" className="flex-1">
        {problem}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close the message"
        onPress={close}
        className="size-11 items-center justify-center active:opacity-70"
      >
        <Icon icon={X} size={22} color="background" />
      </Pressable>
    </View>
  );
}

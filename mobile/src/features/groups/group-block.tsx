import { membersText, type Group } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { blockColors } from "../../components/block-colors.ts";
import { useProfile } from "../session/use-session.ts";

/** One group in the list. */
export function GroupBlock({ group: { id, name, members, isSample } }: { group: Group }) {
  const router = useRouter();
  const { demo } = useProfile();
  const sample = isSample && !demo && "Sample";
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={[name, membersText(members.length), sample].filter(Boolean).join(", ")}
      onPress={() => router.push(`/groups/${id}`)}
      className={`gap-2 rounded-block p-5 active:opacity-90 ${blockColors.groups}`}
    >
      <View className="flex-row flex-wrap items-center justify-between gap-x-4">
        <AppText weight="semibold" color="block" className="shrink text-lg">
          {name}
        </AppText>
        {sample && (
          <AppText color="block" className="text-sm">
            {sample}
          </AppText>
        )}
      </View>
      <AppText color="block">{membersText(members.length)}</AppText>
    </Pressable>
  );
}

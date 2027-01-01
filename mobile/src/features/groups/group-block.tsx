import { lastMessageText, membersText, namesIn, unreadLabel, type Chat, type Group } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { blockColors } from "../../components/block-colors.ts";
import { Unread } from "../../components/unread.tsx";
import { useProfile } from "../session/use-session.ts";

/** One group in the list. It opens the chat, and from there one tap leads to the people and the projects. */
export function GroupBlock({ group: { id, name, members, isSample }, chat }: { group: Group; chat: Chat | undefined }) {
  const router = useRouter();
  const { id: myId, demo } = useProfile();
  const unread = chat?.unread ?? 0;
  const last = chat ? lastMessageText(chat, namesIn(members, myId)) : "";
  const about = [membersText(members.length), isSample && !demo && "sample"].filter(Boolean).join(", ");
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={[name, about, unread > 0 && unreadLabel(unread), last].filter(Boolean).join(", ")}
      onPress={() => router.push(`/groups/${id}/chat`)}
      className={`gap-2 rounded-block p-5 active:opacity-90 ${blockColors.groups}`}
    >
      <View className="flex-row flex-wrap items-center justify-between gap-x-4">
        <AppText weight="semibold" color="block" className="shrink text-lg">
          {name}
        </AppText>
        <AppText color="block" className="text-sm">
          {about}
        </AppText>
      </View>
      <View className="flex-row items-center gap-3">
        <AppText numberOfLines={1} weight={unread > 0 ? "semibold" : "regular"} color="block" className="flex-1">
          {last}
        </AppText>
        <Unread count={unread} isOnBlock />
      </View>
    </Pressable>
  );
}

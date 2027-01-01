import { allUnread, groupsAnswer, groupsByNews, homeTexts, lastMessageText, namesIn, sections, unreadLabel } from "@life-pulse/shared";
import { View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { PersonMark } from "../../components/person-mark.tsx";
import { Unread } from "../../components/unread.tsx";
import { useChats, usePlans } from "../plans/use-plans.ts";
import { useProfile } from "../session/use-session.ts";
import { HomeTile, TileText } from "./home-tile.tsx";

/** The chat where something has happened last. */
export function GroupsTile() {
  const { id: myId } = useProfile();
  const { chats } = useChats();
  const { data: { groups } = { groups: [] } } = usePlans(groupsAnswer);
  const [newest] = groupsByNews(groups, chats);
  if (!newest) {
    return (
      <HomeTile section="groups" name={sections.groups.name} label={homeTexts.noGroups}>
        <TileText>{homeTexts.noGroups}</TileText>
      </HomeTile>
    );
  }
  const { group, chat } = newest;
  const unread = chat?.unread ?? 0;
  const last = chat ? lastMessageText(chat, namesIn(group.members, myId)) : "";
  const others = allUnread(chats) - unread;
  const elsewhere = others > 0 ? `${unreadLabel(others)} in other groups` : "";
  return (
    <HomeTile section="groups" name={group.name} to={`/groups/${group.id}/chat`} label={[unread > 0 && unreadLabel(unread), last, elsewhere].filter(Boolean).join(", ")}>
      <View className="flex-row items-center gap-3">
        <View className="flex-row">
          {group.members
            .filter(({ id }) => id !== myId)
            .slice(0, 2)
            .map((member, place) => (
              <View key={member.id} className={`rounded-full border-2 border-groups ${place > 0 ? "-ml-3" : ""}`}>
                <PersonMark person={member} members={group.members} size={40} />
              </View>
            ))}
        </View>
        <AppText numberOfLines={2} weight={unread > 0 ? "semibold" : "regular"} color="block" className="flex-1 text-sm">
          {last}
        </AppText>
        <Unread count={unread} isOnBlock />
      </View>
      {elsewhere !== "" && <TileText>{elsewhere}</TileText>}
    </HomeTile>
  );
}

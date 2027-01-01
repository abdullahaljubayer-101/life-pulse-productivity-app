import { allUnread, groupsByNews, homeTexts, lastMessageText, namesIn, sections, unreadLabel } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { PersonMark } from "../../components/person-mark.tsx";
import { Unread } from "../../components/unread.tsx";
import { chatsQuery, groupsQuery } from "../plans/plans.ts";
import { useProfile } from "../session/use-session.ts";
import { HomeTile, TileText } from "./home-tile.tsx";

/** The chat where something has happened last. */
export function GroupsTile({ className }: { className?: string }) {
  const { id: myId } = useProfile();
  const { data } = useQuery(groupsQuery);
  const { data: { chats = [] } = {} } = useQuery(chatsQuery);
  const [newest] = groupsByNews(data?.groups ?? [], chats);
  if (!newest) {
    return (
      <HomeTile section="groups" name={sections.groups.name} className={className}>
        <TileText>{data ? homeTexts.noGroups : ""}</TileText>
      </HomeTile>
    );
  }
  const { group, chat } = newest;
  const unread = chat?.unread ?? 0;
  const elsewhere = allUnread(chats) - unread;
  return (
    <HomeTile section="groups" name={group.name} to={`/groups/${group.id}/chat`} className={className}>
      <div className="flex items-center gap-3">
        <span className="flex shrink-0">
          {group.members
            .filter(({ id }) => id !== myId)
            .slice(0, 2)
            .map((member) => (
              <span key={member.id} className="rounded-full ring-2 ring-groups not-first:-ml-3">
                <PersonMark person={member} members={group.members} size={40} />
              </span>
            ))}
        </span>
        <p className={`line-clamp-2 min-w-0 grow text-sm wrap-anywhere ${unread > 0 ? "font-semibold" : ""}`}>{chat ? lastMessageText(chat, namesIn(group.members, myId)) : ""}</p>
        <Unread count={unread} label={unreadLabel(unread)} className="ring-0" />
      </div>
      {elsewhere > 0 && <TileText>{unreadLabel(elsewhere)} in other groups</TileText>}
    </HomeTile>
  );
}

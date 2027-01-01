import { groupsByNews, groupTexts, lastMessageText, membersText, namesIn, sections, unreadLabel, type Chat, type Group } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { Plus, Users } from "lucide-react";
import { Link } from "react-router";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { blockColors } from "../../components/block-colors.ts";
import { ButtonLink } from "../../components/button.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { Unread } from "../../components/unread.tsx";
import { chatsQuery, groupsQuery } from "../plans/plans.ts";
import { useProfile } from "../session/use-session.ts";

export function GroupsPage() {
  const { name, color } = sections.groups;
  usePageTitle(name);
  const { data: { chats = [] } = {} } = useQuery(chatsQuery);
  return (
    <>
      <PageHeader title={name} color={color}>
        <p>{groupTexts.about}</p>
      </PageHeader>
      <div className="flex flex-wrap gap-2.5 px-1">
        <ButtonLink to="/groups/new">
          <Plus aria-hidden size={20} />
          Make a group
        </ButtonLink>
        <ButtonLink to="/join" look="quiet">
          Join with a code
        </ButtonLink>
      </div>
      <Answer question={useQuery(groupsQuery)}>
        {({ groups }) =>
          groups.length === 0 ? (
            <StateMessage icon={Users} title="No groups yet" text="Make one and invite your people, or join with a link." />
          ) : (
            <ul className="grid gap-2.5 lg:grid-cols-2">
              {groupsByNews(groups, chats).map(({ group, chat }) => (
                <li key={group.id} className="flex">
                  <GroupBlock group={group} chat={chat} />
                </li>
              ))}
            </ul>
          )
        }
      </Answer>
    </>
  );
}

/** Opens the chat. From there, one press leads to the people and the projects. */
function GroupBlock({ group: { id, name, members, isSample }, chat }: { group: Group; chat: Chat | undefined }) {
  const { id: myId, demo } = useProfile();
  const unread = chat?.unread ?? 0;
  return (
    <Link to={`/groups/${id}/chat`} className={`flex min-w-0 grow flex-col gap-2 rounded-block p-5 transition-opacity hover:opacity-90 ${blockColors.groups}`}>
      <span className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="min-w-0 text-lg font-semibold wrap-anywhere">{name}</span>
        <span className="text-sm">
          {membersText(members.length)}
          {isSample && !demo && ", sample"}
        </span>
      </span>
      <span className="flex items-center justify-between gap-3">
        <span className={`line-clamp-1 min-w-0 wrap-anywhere ${unread > 0 ? "font-semibold" : ""}`}>{chat ? lastMessageText(chat, namesIn(members, myId)) : ""}</span>
        <Unread count={unread} label={unreadLabel(unread)} className="ring-0" />
      </span>
    </Link>
  );
}

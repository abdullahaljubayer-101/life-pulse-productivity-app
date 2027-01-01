import { groupTexts, membersText, sections, type Group } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { Plus, Users } from "lucide-react";
import { Link } from "react-router";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { blockColors } from "../../components/block-colors.ts";
import { ButtonLink } from "../../components/button.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { groupsQuery } from "../plans/plans.ts";
import { useProfile } from "../session/use-session.ts";

export function GroupsPage() {
  const { name, color } = sections.groups;
  usePageTitle(name);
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
              {groups.map((group) => (
                <li key={group.id} className="flex">
                  <GroupBlock group={group} />
                </li>
              ))}
            </ul>
          )
        }
      </Answer>
    </>
  );
}

function GroupBlock({ group: { id, name, members, isSample } }: { group: Group }) {
  const { demo } = useProfile();
  return (
    <Link to={`/groups/${id}`} className={`flex min-w-0 grow flex-col gap-2 rounded-block p-5 transition-opacity hover:opacity-90 ${blockColors.groups}`}>
      <span className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="min-w-0 text-lg font-semibold wrap-anywhere">{name}</span>
        {isSample && !demo && <span className="text-sm">Sample</span>}
      </span>
      <span>{membersText(members.length)}</span>
    </Link>
  );
}

import { groupsAnswer, groupsByNews, groupTexts, sections } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { Users, Video } from "lucide-react-native";
import { AddLink } from "../../../components/add-link.tsx";
import { Answer } from "../../../components/answer.tsx";
import { Button } from "../../../components/button.tsx";
import { HeaderSearch } from "../../../components/header-search.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { StateMessage } from "../../../components/state-message.tsx";
import { GroupBlock } from "../../../features/groups/group-block.tsx";
import { useChats, usePlans } from "../../../features/plans/use-plans.ts";

export default function GroupsScreen() {
  const router = useRouter();
  const { name, color } = sections.groups;
  const { chats } = useChats();
  return (
    <Page header={<PageHeader title={name} color={color} about={groupTexts.about} action={<HeaderSearch />} />}>
      <AddLink title="Make a group" href="/groups/new" />
      <Button title="Join with a code" look="quiet" role="link" onPress={() => router.push("/groups/join")} />
      <Answer question={usePlans(groupsAnswer)}>
        {({ groups }) =>
          groups.length === 0 ? (
            <StateMessage icon={Users} title="No groups yet" text="Make one and invite your people, or join with a code." />
          ) : (
            groupsByNews(groups, chats).map(({ group, chat }) => <GroupBlock key={group.id} group={group} chat={chat} />)
          )
        }
      </Answer>
      <Button title="Calls on this phone" icon={Video} look="outline" role="link" onPress={() => router.push("/calls")} className="self-center" />
    </Page>
  );
}

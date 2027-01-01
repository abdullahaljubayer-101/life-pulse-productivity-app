import { groupAnswer, membersText, projectOrder, type Group, type Project } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { MessageCircle, Plus } from "lucide-react-native";
import { View } from "react-native";
import { Answer } from "../../../../components/answer.tsx";
import { AppText } from "../../../../components/app-text.tsx";
import { Button } from "../../../../components/button.tsx";
import { PageHeader } from "../../../../components/page-header.tsx";
import { Page } from "../../../../components/page.tsx";
import { Part } from "../../../../components/part.tsx";
import { groupPageQuery } from "../../../../features/groups/ask-api.ts";
import { InvitePart } from "../../../../features/groups/invite-part.tsx";
import { MembersPart } from "../../../../features/groups/members-part.tsx";
import { DeletePart, LeavePart, RenamePart } from "../../../../features/groups/owner-parts.tsx";
import { usePlan } from "../../../../features/plans/use-plans.ts";
import { ProjectBlock } from "../../../../features/projects/project-block.tsx";

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const question = usePlan("group", groupAnswer, id);
  const group = question.data?.group;
  return (
    <Page
      header={
        <PageHeader title={group?.name ?? "Group"} color="groups" withBack backTo="/groups" about={group && membersText(group.members.length)}>
          {/* Somebody who has come from the chat goes back to it, and does not open it twice. */}
          {group && <Button title="Open the chat" icon={MessageCircle} look="block-primary" role="link" onPress={() => router.dismissTo(`/groups/${id}/chat`)} className="self-start" />}
        </PageHeader>
      }
    >
      <Answer question={question}>{(loaded) => <Content {...loaded} />}</Answer>
    </Page>
  );
}

/** Projects and members are on the phone. Only the link and the removed people are asked each time. */
function Content({ group, projects }: { group: Group; projects: Project[] }) {
  const { isOwner, members } = group;
  const page = useQuery(groupPageQuery(group.id));
  return (
    <>
      <ProjectsPart id={group.id} projects={projects} />
      {page.data ? (
        <InvitePart page={page.data} />
      ) : (
        <Part title="Invite people">
          <Answer question={page}>{() => null}</Answer>
        </Part>
      )}
      <MembersPart group={group} removed={page.data?.removed ?? []} />
      <View className="gap-2.5 pt-2">
        {isOwner && <RenamePart key={group.name} group={group} />}
        <LeavePart group={group} projects={projects} />
        {isOwner && members.length > 1 && <DeletePart group={group} />}
      </View>
    </>
  );
}

function ProjectsPart({ id, projects }: { id: string; projects: Project[] }) {
  const router = useRouter();
  return (
    <Part title="Projects">
      {projects.length > 0 ? (
        [...projects].sort(projectOrder).map((project) => <ProjectBlock key={project.id} project={project} isInGroup />)
      ) : (
        <AppText color="quiet">No shared projects yet. You can also open one of your own and share it.</AppText>
      )}
      <Button title="New project" icon={Plus} role="link" onPress={() => router.push(`/projects/new?group=${id}`)} className="self-start" />
    </Part>
  );
}

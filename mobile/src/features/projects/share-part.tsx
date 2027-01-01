import { groupOptions, groupsAnswer, groupTexts, projectSchema, stoppedSharingSchema, type Project } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Users } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { sendToApi } from "../../api/client.ts";
import { AppText } from "../../components/app-text.tsx";
import { AskFirst } from "../../components/ask-first.tsx";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { PickField } from "../../components/pick-field.tsx";
import { askApi } from "../groups/ask-api.ts";
import { usePlans } from "../plans/use-plans.ts";
import { useProfile } from "../session/use-session.ts";

/** Gives a private project to a group, or ends that. Both say first what happens. */
export function SharePart({ project }: { project: Project }) {
  return project.group ? <StopPart project={project} /> : <StartPart project={project} />;
}

function StartPart({ project: { id } }: { project: Project }) {
  const router = useRouter();
  const { data: { groups = [] } = {} } = usePlans(groupsAnswer);
  const [isOpen, setIsOpen] = useState(false);
  const [groupId, setGroupId] = useState("");
  const share = useMutation({ mutationFn: () => askApi(() => sendToApi("PUT", `/projects/${id}/group`, projectSchema, { groupId })) });
  if (!isOpen) return <Button title="Share with a group" icon={Users} look="quiet" onPress={() => setIsOpen(true)} className="self-start" />;
  return (
    <View className="gap-4 rounded-block bg-quiet-surface p-5">
      {groups.length === 0 ? (
        <>
          <AppText>You are in no group yet.</AppText>
          <Button title="Make a group" role="link" onPress={() => router.push("/groups/new")} className="self-start" />
        </>
      ) : (
        <>
          <PickField label="Group" choices={groupOptions(groups, "Choose a group")} value={groupId} onChange={setGroupId} />
          <AppText>{groupTexts.beforeSharing}</AppText>
        </>
      )}
      {share.error && <ErrorText>{share.error.message}</ErrorText>}
      <View className="flex-row flex-wrap gap-2.5">
        {groups.length > 0 && <Button title={share.isPending ? "One moment" : "Share the project"} disabled={!groupId || share.isPending} onPress={() => share.mutate()} />}
        <Button title="Go back" look="outline" disabled={share.isPending} onPress={() => setIsOpen(false)} />
      </View>
    </View>
  );
}

function StopPart({ project }: { project: Project }) {
  const { id: myId } = useProfile();
  const router = useRouter();
  const stop = useMutation({
    mutationFn: () => askApi(() => sendToApi("DELETE", `/projects/${project.id}/group`, stoppedSharingSchema)),
    // It is gone for the owner of the group, when somebody else has shared it.
    onSuccess: ({ project: back }) => {
      if (!back) router.dismissTo(`/groups/${project.group!.id}`);
    },
  });
  if (!project.canStopSharing) return null;
  return (
    <AskFirst
      button="Stop sharing"
      question={<AppText>{groupTexts.stopSharing(project, myId)}</AppText>}
      confirm="Stop sharing"
      isSending={stop.isPending}
      error={stop.error}
      onConfirm={() => stop.mutate()}
    />
  );
}

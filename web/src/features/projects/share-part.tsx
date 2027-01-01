import { groupOptions, groupTexts, projectSchema, stoppedSharingSchema, type Project } from "@life-pulse/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { sendToApi } from "../../api/client.ts";
import { AskFirst } from "../../components/ask-first.tsx";
import { Button, ButtonLink } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { SelectField } from "../../components/select-field.tsx";
import { groupsQuery, useRefreshPlans } from "../plans/plans.ts";
import { useProfile } from "../session/use-session.ts";

/** Gives a private project to a group, or ends that. Both say first what happens. */
export function SharePart({ project }: { project: Project }) {
  return project.group ? <StopPart project={project} /> : <StartPart project={project} />;
}

function StartPart({ project: { id } }: { project: Project }) {
  const { data: { groups = [] } = {} } = useQuery(groupsQuery);
  const [isOpen, setIsOpen] = useState(false);
  const [groupId, setGroupId] = useState("");
  const refresh = useRefreshPlans();
  const share = useMutation({ mutationFn: () => sendToApi("PUT", `/projects/${id}/group`, projectSchema, { groupId }), onSuccess: refresh });

  if (!isOpen) {
    return (
      <Button look="quiet" className="self-start" onClick={() => setIsOpen(true)}>
        <Users aria-hidden size={18} />
        Share with a group
      </Button>
    );
  }
  return (
    <div role="group" aria-label="Share with a group" className="flex flex-col gap-4 rounded-block bg-quiet-surface p-5">
      {groups.length === 0 ? (
        <>
          <p>You are in no group yet.</p>
          <ButtonLink to="/groups/new" className="self-start">
            Make a group
          </ButtonLink>
        </>
      ) : (
        <>
          <SelectField label="Group" choices={groupOptions(groups, "Choose a group")} value={groupId} onChange={(event) => setGroupId(event.target.value)} />
          <p>{groupTexts.beforeSharing}</p>
        </>
      )}
      {share.error && <ErrorText>{share.error.message}</ErrorText>}
      <div className="flex flex-wrap gap-2.5">
        {groups.length > 0 && (
          <Button disabled={!groupId || share.isPending} onClick={() => share.mutate()}>
            {share.isPending ? "One moment" : "Share the project"}
          </Button>
        )}
        <Button look="outline" disabled={share.isPending} onClick={() => setIsOpen(false)}>
          Go back
        </Button>
      </div>
    </div>
  );
}

function StopPart({ project }: { project: Project }) {
  const { id: myId } = useProfile();
  const navigate = useNavigate();
  const refresh = useRefreshPlans();
  const stop = useMutation({
    mutationFn: () => sendToApi("DELETE", `/projects/${project.id}/group`, stoppedSharingSchema),
    onSuccess: async ({ project: back }) => {
      // It is gone for the owner of the group, when somebody else has shared it.
      if (!back) await navigate(`/groups/${project.group!.id}`, { replace: true });
      await refresh();
    },
  });
  if (!project.canStopSharing) return null;
  return (
    <AskFirst
      button="Stop sharing"
      question={<p>{groupTexts.stopSharing(project, myId)}</p>}
      confirm="Stop sharing"
      isSending={stop.isPending}
      error={stop.error}
      onConfirm={() => stop.mutate()}
    />
  );
}

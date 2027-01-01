import {
  changeGroupSchema, groupPageSchema, groupTexts, maxGroupName, membersText, nothingSchema, projectOrder, sections, type GroupPage as Page, type Project,
} from "@life-pulse/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FolderPlus, MessageCircle, Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { sendToApi } from "../../api/client.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { AskFirst } from "../../components/ask-first.tsx";
import { Button, ButtonLink } from "../../components/button.tsx";
import { FormEnd } from "../../components/form-end.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { Part } from "../../components/part.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";
import { groupQuery, projectsQuery, useRefreshPlans } from "../plans/plans.ts";
import { useBack } from "../plans/use-back.ts";
import { ProjectBlock } from "../projects/project-block.tsx";
import { useIsGuest } from "../session/use-session.ts";
import { InvitePart } from "./invite-part.tsx";
import { LeavePart } from "./leave-part.tsx";
import { MembersPart } from "./members-part.tsx";

export function GroupPage() {
  const { id = "" } = useParams();
  usePageTitle("Group");
  const { data: { projects = [] } = {} } = useQuery(projectsQuery);
  return <Answer question={useQuery(groupQuery(id))}>{(page) => <OneGroup page={page} projects={projects} />}</Answer>;
}

function OneGroup({ page, projects }: { page: Page; projects: Project[] }) {
  const { group, removed } = page;
  const { id, name, members, isOwner } = group;
  const isGuest = useIsGuest();
  const back = useBack(isGuest ? { to: `/groups/${id}/chat`, name: "Chat" } : { to: "/groups", name: sections.groups.name });
  return (
    <>
      <PageHeader title={name} color="groups" back={back}>
        <p>{membersText(members.length)}</p>
        <ButtonLink to={`/groups/${id}/chat`} look="block-primary" className="self-start">
          <MessageCircle aria-hidden size={20} />
          Open the chat
        </ButtonLink>
      </PageHeader>
      <div className="grid items-start gap-x-10 gap-y-8 px-1 pt-2 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-8">
          <ProjectsPart id={id} projects={projects.filter((project) => project.group?.id === id)} />
          {!isGuest && <InvitePart page={page} />}
        </div>
        <div className="flex min-w-0 flex-col gap-8">
          <MembersPart group={group} removed={removed} />
          {/* A guest leaves with the button at the top. */}
          {!isGuest && (
            <section className="flex flex-col items-start gap-2.5 border-t border-line pt-5">
              {isOwner && <RenamePart key={name} id={id} name={name} />}
              <LeavePart group={group} projects={projects} />
              {isOwner && members.length > 1 && <DeletePart id={id} />}
            </section>
          )}
        </div>
      </div>
    </>
  );
}

function ProjectsPart({ id, projects }: { id: string; projects: Project[] }) {
  const isGuest = useIsGuest();
  return (
    <Part title="Projects">
      {projects.length > 0 ? (
        <ul className="flex flex-col gap-2.5">
          {projects.toSorted(projectOrder).map((project) => (
            <li key={project.id} className="flex">
              <ProjectBlock project={project} isInGroup />
            </li>
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-3 text-quiet-text">
          <FolderPlus aria-hidden size={22} className="shrink-0" />
          No shared projects yet.{!isGuest && " You can also open one of your own and share it."}
        </p>
      )}
      {!isGuest && (
        <ButtonLink to={`/projects/new?group=${id}`} className="self-start">
          <Plus aria-hidden size={20} />
          New project
        </ButtonLink>
      )}
    </Part>
  );
}

function RenamePart({ id, name }: { id: string; name: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const refresh = useRefreshPlans();
  const { form, errors, message, isSending } = useForm({
    schema: changeGroupSchema,
    send: (input) => sendToApi("PATCH", `/groups/${id}`, groupPageSchema, input),
    onDone: async () => {
      await refresh();
      setIsOpen(false);
    },
  });
  if (!isOpen) {
    return (
      <Button look="quiet" onClick={() => setIsOpen(true)}>
        Change the name
      </Button>
    );
  }
  return (
    <form {...form} className="flex w-full max-w-md flex-col gap-4 pb-4">
      <TextField label="Name of the group" name="name" defaultValue={name} maxLength={maxGroupName} hint={groupTexts.rename} error={errors.name} autoFocus />
      <FormEnd button="Save" message={message} isSending={isSending} />
    </form>
  );
}

function DeletePart({ id }: { id: string }) {
  const navigate = useNavigate();
  const refresh = useRefreshPlans();
  const remove = useMutation({
    mutationFn: () => sendToApi("DELETE", `/groups/${id}`, nothingSchema),
    onSuccess: async () => {
      await navigate("/groups", { replace: true });
      await refresh();
    },
  });
  return (
    <AskFirst
      button="Delete the group"
      question={<p>{groupTexts.deleteGroup}</p>}
      confirm="Delete the group"
      isSending={remove.isPending || remove.isSuccess}
      error={remove.error}
      onConfirm={() => remove.mutate()}
    />
  );
}

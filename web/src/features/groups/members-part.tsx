import { groupPageSchema, groupTexts, memberText, type Group, type GroupPage, type Member } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { sendToApi } from "../../api/client.ts";
import { Avatar } from "../../components/avatar.tsx";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { Part } from "../../components/part.tsx";
import { useRefreshPlans } from "../plans/plans.ts";
import { useProfile } from "../session/use-session.ts";

export function MembersPart({ group, removed }: { group: Group; removed: GroupPage["removed"] }) {
  const { id, members, isOwner } = group;
  const { id: myId } = useProfile();
  return (
    <Part title="Members">
      <ul className="flex flex-col">
        {members.map((member) => (
          <MemberRow key={member.id} groupId={id} member={member} canRemove={isOwner && member.id !== myId} />
        ))}
      </ul>
      {removed.length > 0 && <RemovedPeople groupId={id} people={removed} />}
    </Part>
  );
}

function MemberRow({ groupId, member, canRemove }: { groupId: string; member: Member; canRemove: boolean }) {
  const { id, name } = member;
  const { id: myId } = useProfile();
  const [isAsking, setIsAsking] = useState(false);
  const refresh = useRefreshPlans();
  const remove = useMutation({
    mutationFn: () => sendToApi("DELETE", `/groups/${groupId}/members/${id}`, groupPageSchema),
    onSuccess: refresh,
  });
  const role = memberText(member, myId);
  return (
    <li className="flex flex-col gap-3 border-b border-line py-2.5">
      <div className="flex items-center gap-3">
        <Avatar name={name} photoUrl={null} size={40} />
        <span className="flex min-w-0 grow flex-col">
          <span className="font-medium wrap-anywhere">{name}</span>
          {role && <span className="text-sm text-quiet-text">{role}</span>}
        </span>
        {canRemove && !isAsking && (
          <Button look="quiet" aria-label={`Remove ${name}`} onClick={() => setIsAsking(true)}>
            Remove
          </Button>
        )}
      </div>
      {isAsking && (
        <div role="group" aria-label={`Remove ${name}`} className="flex flex-col gap-4 rounded-block bg-quiet-surface p-5">
          <p>{groupTexts.removeMember(name)}</p>
          {remove.error && <ErrorText>{remove.error.message}</ErrorText>}
          <div className="flex flex-wrap gap-2.5">
            <Button autoFocus look="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>
              {remove.isPending ? "One moment" : `Remove ${name}`}
            </Button>
            <Button look="outline" disabled={remove.isPending} onClick={() => setIsAsking(false)}>
              Go back
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

function RemovedPeople({ groupId, people }: { groupId: string; people: GroupPage["removed"] }) {
  const refresh = useRefreshPlans();
  const allow = useMutation({
    mutationFn: (id: string) => sendToApi("DELETE", `/groups/${groupId}/removed/${id}`, groupPageSchema),
    onSuccess: refresh,
  });
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-semibold">Removed</h3>
      <p className="text-sm text-quiet-text">{groupTexts.removed}</p>
      {allow.error && <ErrorText>{allow.error.message}</ErrorText>}
      <ul>
        {people.map(({ id, name }) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
            <span className="min-w-0 wrap-anywhere">{name}</span>
            <Button look="quiet" aria-label={`Allow ${name} again`} disabled={allow.isPending} onClick={() => allow.mutate(id)}>
              Allow again
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

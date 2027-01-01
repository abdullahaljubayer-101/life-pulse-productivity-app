import { groupPageSchema, groupTexts, memberText, type Group, type GroupPage, type Member } from "@life-pulse/shared";
import { useState } from "react";
import { View } from "react-native";
import { sendToApi } from "../../api/client.ts";
import { AppText } from "../../components/app-text.tsx";
import { Avatar } from "../../components/avatar.tsx";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { Part } from "../../components/part.tsx";
import { useProfile } from "../session/use-session.ts";
import { useGroupChange } from "./ask-api.ts";

export function MembersPart({ group, removed }: { group: Group; removed: GroupPage["removed"] }) {
  const { id, members, isOwner } = group;
  const { id: myId } = useProfile();
  return (
    <Part title="Members">
      {members.map((member) => (
        <MemberRow key={member.id} groupId={id} member={member} canRemove={isOwner && member.id !== myId} />
      ))}
      {removed.length > 0 && <RemovedPeople groupId={id} people={removed} />}
    </Part>
  );
}

function MemberRow({ groupId, member, canRemove }: { groupId: string; member: Member; canRemove: boolean }) {
  const { id, name } = member;
  const { id: myId } = useProfile();
  const [isAsking, setIsAsking] = useState(false);
  const remove = useGroupChange(groupId, { ask: () => sendToApi("DELETE", `/groups/${groupId}/members/${id}`, groupPageSchema) });
  const role = memberText(member, myId);
  return (
    <View className="gap-3 py-1">
      {/* With very big letters, the button goes below the name. */}
      <View className="flex-row flex-wrap items-center gap-3">
        <View accessible className="min-w-40 flex-1 flex-row items-center gap-3">
          <Avatar name={name} photoUrl={null} size={40} />
          <View className="flex-1">
            <AppText weight="medium" className="text-base">
              {name}
            </AppText>
            {role !== "" && <AppText color="quiet">{role}</AppText>}
          </View>
        </View>
        {canRemove && !isAsking && <Button title="Remove" label={`Remove ${name}`} look="quiet" onPress={() => setIsAsking(true)} />}
      </View>
      {isAsking && (
        <View className="gap-4 rounded-block bg-quiet-surface p-5">
          <AppText>{groupTexts.removeMember(name)}</AppText>
          {remove.error && <ErrorText>{remove.error.message}</ErrorText>}
          <View className="flex-row flex-wrap gap-2.5">
            <Button title={remove.isPending ? "One moment" : `Remove ${name}`} look="danger" disabled={remove.isPending} onPress={() => remove.mutate()} />
            <Button title="Go back" look="outline" disabled={remove.isPending} onPress={() => setIsAsking(false)} />
          </View>
        </View>
      )}
    </View>
  );
}

function RemovedPeople({ groupId, people }: { groupId: string; people: GroupPage["removed"] }) {
  return (
    <View className="gap-2 pt-2">
      <AppText weight="medium">Removed</AppText>
      <AppText color="quiet">{groupTexts.removed}</AppText>
      {people.map((person) => (
        <RemovedRow key={person.id} groupId={groupId} person={person} />
      ))}
    </View>
  );
}

function RemovedRow({ groupId, person: { id, name } }: { groupId: string; person: { id: string; name: string } }) {
  const allow = useGroupChange(groupId, { ask: () => sendToApi("DELETE", `/groups/${groupId}/removed/${id}`, groupPageSchema) });
  return (
    <View className="flex-row flex-wrap items-center gap-2">
      <AppText className="min-w-24 flex-1 text-base">{name}</AppText>
      <Button title="Allow again" label={`Allow ${name} again`} look="quiet" disabled={allow.isPending} onPress={() => allow.mutate()} />
      {allow.error && <ErrorText>{allow.error.message}</ErrorText>}
    </View>
  );
}

import { changeGroupSchema, groupPageSchema, groupTexts, leavingOf, leftGroupSchema, maxGroupName, nothingSchema, type Group, type Project } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { sendToApi } from "../../api/client.ts";
import { AppText } from "../../components/app-text.tsx";
import { AskFirst } from "../../components/ask-first.tsx";
import { Button } from "../../components/button.tsx";
import { FormEnd } from "../../components/form-end.tsx";
import { PickField } from "../../components/pick-field.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";
import { useProfile } from "../session/use-session.ts";
import { askApi, useGroupChange } from "./ask-api.ts";

export function RenamePart({ group: { id, name } }: { group: Group }) {
  const [isOpen, setIsOpen] = useState(false);
  const form = useForm({
    first: { name },
    schema: changeGroupSchema,
    send: (input) => askApi(() => sendToApi("PATCH", `/groups/${id}`, groupPageSchema, input)),
    onDone: () => setIsOpen(false),
  });
  if (!isOpen) return <Button title="Change the name" look="quiet" onPress={() => setIsOpen(true)} className="self-start" />;
  return (
    <View className="gap-4 pb-3">
      <TextField label="Name of the group" maxLength={maxGroupName} hint={groupTexts.rename} {...form.field("name")} />
      <FormEnd button="Save" form={form} />
    </View>
  );
}

/** Away from the page of a group that is not there any more. */
function useLeaveGroup() {
  const router = useRouter();
  return () => router.dismissTo("/groups");
}

/** An owner chooses who comes next. Nobody leaves without knowing what happens with the shared projects. */
export function LeavePart({ group, projects }: { group: Group; projects: Project[] }) {
  const { id: myId } = useProfile();
  const { text, choices, isEnd } = leavingOf(group, myId, projects);
  const [chosen, setChosen] = useState("");
  const newOwnerId = choices.some(({ id }) => id === chosen) ? chosen : choices[0]?.id;
  const leave = useGroupChange(group.id, {
    ask: () => sendToApi("POST", `/groups/${group.id}/leave`, leftGroupSchema, { newOwnerId }),
    onDone: useLeaveGroup(),
  });
  return (
    <AskFirst
      button={isEnd ? "Leave and delete the group" : "Leave the group"}
      question={
        <>
          <AppText>{text}</AppText>
          {newOwnerId !== undefined && (
            <PickField label="Who is the owner after you?" choices={choices.map(({ id, name }) => ({ value: id, name }))} value={newOwnerId} onChange={setChosen} />
          )}
        </>
      }
      confirm={isEnd ? "Delete the group" : "Leave the group"}
      isSending={leave.isPending || leave.isSuccess}
      error={leave.error}
      onConfirm={() => leave.mutate()}
    />
  );
}

export function DeletePart({ group: { id } }: { group: Group }) {
  const remove = useGroupChange(id, { ask: () => sendToApi("DELETE", `/groups/${id}`, nothingSchema), onDone: useLeaveGroup() });
  return (
    <AskFirst
      button="Delete the group"
      question={<AppText>{groupTexts.deleteGroup}</AppText>}
      confirm="Delete the group"
      isSending={remove.isPending || remove.isSuccess}
      error={remove.error}
      onConfirm={() => remove.mutate()}
    />
  );
}

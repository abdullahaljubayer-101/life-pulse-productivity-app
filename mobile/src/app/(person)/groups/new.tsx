import { groupPageSchema, groupTexts, maxGroupName, newGroupSchema, newId, roomText } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { useState } from "react";
import { sendToApi } from "../../../api/client.ts";
import { FormEnd } from "../../../components/form-end.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { TextField } from "../../../components/text-field.tsx";
import { useForm } from "../../../components/use-form.ts";
import { askApi } from "../../../features/groups/ask-api.ts";

export default function NewGroupScreen() {
  const router = useRouter();
  // The same id for every try, so a lost answer never makes two groups.
  const [id] = useState(newId);
  const form = useForm({
    first: { name: "" },
    schema: newGroupSchema,
    send: (input) => askApi(() => sendToApi("POST", "/groups", groupPageSchema, { ...input, id })),
    onDone: ({ group }) => router.replace(`/groups/${group.id}`),
  });
  return (
    <Page header={<PageHeader title="New group" color="groups" withBack backTo="/groups" about={groupTexts.newGroup} />}>
      <TextField label="Name" maxLength={maxGroupName} hint={roomText} {...form.field("name")} />
      <FormEnd button="Make the group" form={form} />
    </Page>
  );
}

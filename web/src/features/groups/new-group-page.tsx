import { groupPageSchema, groupTexts, maxGroupName, newGroupSchema, roomText, sections } from "@life-pulse/shared";
import { useNavigate } from "react-router";
import { useAdd } from "../../api/use-add.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { FormEnd } from "../../components/form-end.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";
import { useRefreshPlans } from "../plans/plans.ts";

export function NewGroupPage() {
  usePageTitle("New group");
  const navigate = useNavigate();
  const refresh = useRefreshPlans();
  const add = useAdd("/groups", groupPageSchema);
  const { form, errors, message, isSending } = useForm({
    schema: newGroupSchema,
    send: add,
    onDone: async ({ group }) => {
      await refresh();
      await navigate(`/groups/${group.id}`, { replace: true });
    },
  });
  return (
    <>
      <PageHeader title="New group" color="groups" back={{ to: "/groups", name: sections.groups.name }}>
        <p>{groupTexts.newGroup}</p>
      </PageHeader>
      <form {...form} className="flex max-w-md flex-col gap-5 px-1">
        <TextField label="Name" name="name" maxLength={maxGroupName} hint={roomText} error={errors.name} />
        <FormEnd button="Make the group" message={message} isSending={isSending} />
      </form>
    </>
  );
}

import { accountTexts, deleteAccountSchema, doneSchema } from "@life-pulse/shared";
import { sendToApi } from "../../../api/client.ts";
import { AppText } from "../../../components/app-text.tsx";
import { FormEnd } from "../../../components/form-end.tsx";
import { inputs } from "../../../components/inputs.ts";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { TextField } from "../../../components/text-field.tsx";
import { useForm } from "../../../components/use-form.ts";
import { useLeave, useProfile } from "../../../features/session/use-session.ts";

export default function DeleteScreen() {
  const { demo } = useProfile();
  return (
    <Page header={<PageHeader title="Delete account" color="quietSurface" withBack backTo="/settings" />}>
      {demo ? <AppText>{accountTexts.demoAccount}</AppText> : <DeleteForm />}
    </Page>
  );
}

function DeleteForm() {
  const leave = useLeave();
  const form = useForm({
    first: { password: "" },
    schema: deleteAccountSchema,
    send: (input) => sendToApi("POST", "/me/delete", doneSchema, input),
    onDone: () => leave(accountTexts.accountDeleted),
  });
  return (
    <>
      <AppText>{accountTexts.deleteAccount}</AppText>
      <AppText>{accountTexts.deleteInGroups}</AppText>
      <AppText>{accountTexts.deleteKeepsLogin}</AppText>
      <TextField label="Your password" {...inputs.password} {...form.field("password")} />
      <FormEnd button="Delete everything" look="danger" form={form} />
    </>
  );
}

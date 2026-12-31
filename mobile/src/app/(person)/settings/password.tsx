import { accountTexts, changePasswordSchema, doneSchema } from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { sendToApi } from "../../../api/client.ts";
import { AppText } from "../../../components/app-text.tsx";
import { FormEnd } from "../../../components/form-end.tsx";
import { inputs } from "../../../components/inputs.ts";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { TextField } from "../../../components/text-field.tsx";
import { useForm } from "../../../components/use-form.ts";
import { useProfile } from "../../../features/session/use-session.ts";

export default function PasswordScreen() {
  const { demo } = useProfile();
  return (
    <Page header={<PageHeader title="Change password" color="quietSurface" withBack backTo="/settings" />}>
      {demo ? <AppText>{accountTexts.demoAccount}</AppText> : <PasswordForm />}
    </Page>
  );
}

function PasswordForm() {
  const router = useRouter();
  const form = useForm({
    first: { currentPassword: "", newPassword: "" },
    schema: changePasswordSchema,
    send: (input) => sendToApi("PUT", "/me/password", doneSchema, input),
    onDone: () => router.dismissTo("/settings?passwordChanged=yes"),
  });
  return (
    <>
      <AppText>{accountTexts.newPasswordCounts}</AppText>
      <TextField label="Password now" {...inputs.password} {...form.field("currentPassword")} />
      <TextField label="New password" hint={accountTexts.password} {...inputs.newPassword} {...form.field("newPassword")} />
      <FormEnd button="Save the password" form={form} />
    </>
  );
}

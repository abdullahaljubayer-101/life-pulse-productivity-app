import { accountTexts, deleteAccountSchema, doneSchema } from "@life-pulse/shared";
import { sendToApi } from "../../api/client.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { FormEnd } from "../../components/form-end.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";
import { useLeave, useProfile } from "../session/use-session.ts";

export function DeletePage() {
  usePageTitle("Delete account");
  const { demo } = useProfile();
  const leave = useLeave();
  const { form, errors, message, isSending } = useForm({
    schema: deleteAccountSchema,
    send: (input) => sendToApi("POST", "/me/delete", doneSchema, input),
    onDone: () => leave(accountTexts.accountDeleted),
  });

  return (
    <>
      <PageHeader title="Delete account" color="quietSurface" back={{ to: "/settings", name: "Settings" }} />
      {demo ? (
        <p className="px-1">{accountTexts.demoAccount}</p>
      ) : (
        <form {...form} className="flex max-w-md flex-col gap-5 px-1">
          <p>{accountTexts.deleteAccount}</p>
          <p>{accountTexts.deleteInGroups}</p>
          <p>{accountTexts.deleteKeepsLogin}</p>
          <TextField label="Your password" name="password" type="password" autoComplete="current-password" error={errors.password} />
          <FormEnd button="Delete everything" look="danger" message={message} isSending={isSending} />
        </form>
      )}
    </>
  );
}

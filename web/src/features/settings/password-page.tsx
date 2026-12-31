import { accountTexts, changePasswordSchema, doneSchema } from "@life-pulse/shared";
import { useNavigate } from "react-router";
import { sendToApi } from "../../api/client.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { FormEnd } from "../../components/form-end.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";
import { useProfile, type PageState } from "../session/use-session.ts";

export function PasswordPage() {
  usePageTitle("Change password");
  const { email, demo } = useProfile();
  const navigate = useNavigate();
  const { form, errors, message, isSending } = useForm({
    schema: changePasswordSchema,
    send: (input) => sendToApi("PUT", "/me/password", doneSchema, input),
    onDone: () =>
      navigate("/settings", {
        state: { notice: "Your password is changed. All other devices are logged out." } satisfies PageState,
      }),
  });

  return (
    <>
      <PageHeader title="Change password" color="quietSurface" back={{ to: "/settings", name: "Settings" }} />
      {demo ? (
        <p className="px-1">{accountTexts.demoAccount}</p>
      ) : (
        <form {...form} className="flex max-w-md flex-col gap-5 px-1">
          <p>The new password counts everywhere. {accountTexts.sharedLogin}</p>
          <input type="hidden" name="username" autoComplete="username" value={email} readOnly />
          <TextField
            label="Password now"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            error={errors.currentPassword}
          />
          <TextField
            label="New password"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            hint={accountTexts.password}
            error={errors.newPassword}
          />
          <FormEnd button="Save the password" message={message} isSending={isSending} />
        </form>
      )}
    </>
  );
}

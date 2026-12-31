import { accountTexts, codeSentSchema, forgotPasswordSchema, resetPasswordSchema, signedInSchema } from "@life-pulse/shared";
import { sendToApi } from "../../api/client.ts";
import { FormEnd } from "../../components/form-end.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";
import { useArrive } from "../session/use-session.ts";
import { AccountPage } from "./account-page.tsx";
import { CodeHelp } from "./code-help.tsx";
import { useWaitingCode, type WaitingCode } from "./waiting-code.ts";

/** Two steps: the email, and then the code together with a new password. */
export function ForgotPage() {
  const { waiting, waitFor } = useWaitingCode("reset");
  return (
    <AccountPage title="New password" color="quietSurface">
      {waiting ? (
        <>
          <ResetForm key={waiting.codeId} waiting={waiting} onDone={() => waitFor(null)} />
          <CodeHelp path="/auth/forgot" waiting={waiting} waitFor={waitFor} />
        </>
      ) : (
        <EmailForm waitFor={waitFor} />
      )}
    </AccountPage>
  );
}

function EmailForm({ waitFor }: { waitFor: (code: WaitingCode) => void }) {
  const { form, errors, message, isSending } = useForm({
    schema: forgotPasswordSchema,
    send: (input) => sendToApi("POST", "/auth/forgot", codeSentSchema, input),
    onDone: ({ codeId }, { email }) => waitFor({ codeId, email }),
  });
  return (
    <form {...form} className="flex flex-col gap-5">
      <p>{accountTexts.forgot}</p>
      <TextField label="Email" name="email" type="email" autoComplete="email" error={errors.email} />
      <FormEnd button="Send the code" message={message} isSending={isSending} />
    </form>
  );
}

function ResetForm({ waiting, onDone }: { waiting: WaitingCode; onDone: () => void }) {
  const arrive = useArrive();
  const { form, errors, message, isSending } = useForm({
    schema: resetPasswordSchema.omit({ codeId: true }),
    send: (input) => sendToApi("POST", "/auth/reset", signedInSchema, { codeId: waiting.codeId, ...input }),
    onDone: ({ isNew }) => {
      onDone();
      return isNew ? arrive("/settings", { notice: accountTexts.newHere }) : arrive("/home");
    },
  });
  return (
    <form {...form} className="flex flex-col gap-5">
      <p>{accountTexts.resetCodeSent(waiting.email)}</p>
      <TextField label="Code from the email" name="code" inputMode="numeric" autoComplete="one-time-code" error={errors.code} />
      <input type="hidden" name="username" autoComplete="username" value={waiting.email} readOnly />
      <TextField
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint={accountTexts.password}
        error={errors.password}
      />
      <p className="text-sm text-quiet-text">
        The new password counts everywhere. {accountTexts.sharedLogin} You are logged out of Life Pulse on all other devices.
      </p>
      <FormEnd button="Save and log in" message={message} isSending={isSending} />
    </form>
  );
}

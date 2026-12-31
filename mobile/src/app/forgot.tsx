import { accountTexts, codeSentSchema, forgotPasswordSchema, resetPasswordSchema, signedInSchema } from "@life-pulse/shared";
import { sendToApi } from "../api/client.ts";
import { AppText } from "../components/app-text.tsx";
import { FormEnd } from "../components/form-end.tsx";
import { inputs } from "../components/inputs.ts";
import { PageHeader } from "../components/page-header.tsx";
import { Page } from "../components/page.tsx";
import { TextField } from "../components/text-field.tsx";
import { useForm } from "../components/use-form.ts";
import { CodeHelp } from "../features/accounts/code-help.tsx";
import { useWaitingCode, type WaitingCode } from "../features/accounts/waiting-code.ts";
import { useArrive } from "../features/session/use-session.ts";

/** Two steps: the email, and then the code together with a new password. */
export default function ForgotScreen() {
  const { waiting, waitFor } = useWaitingCode("reset");
  return (
    <Page header={<PageHeader title="New password" color="quietSurface" withBack backTo="/" />}>
      {waiting ? (
        <>
          <ResetForm key={waiting.codeId} waiting={waiting} onDone={() => waitFor(null)} />
          <CodeHelp path="/auth/forgot" waiting={waiting} waitFor={waitFor} />
        </>
      ) : (
        <EmailForm waitFor={waitFor} />
      )}
    </Page>
  );
}

function EmailForm({ waitFor }: { waitFor: (code: WaitingCode) => void }) {
  const form = useForm({
    first: { email: "" },
    schema: forgotPasswordSchema,
    send: (input) => sendToApi("POST", "/auth/forgot", codeSentSchema, input),
    onDone: ({ codeId }, { email }) => waitFor({ codeId, email }),
  });
  return (
    <>
      <AppText>{accountTexts.forgot}</AppText>
      <TextField label="Email" {...inputs.email} {...form.field("email")} />
      <FormEnd button="Send the code" form={form} />
    </>
  );
}

function ResetForm({ waiting, onDone }: { waiting: WaitingCode; onDone: () => void }) {
  const arrive = useArrive();
  const form = useForm({
    first: { code: "", password: "" },
    schema: resetPasswordSchema.omit({ codeId: true }),
    send: (input) => sendToApi("POST", "/auth/reset", signedInSchema, { codeId: waiting.codeId, ...input }),
    onDone: (answer) => {
      onDone();
      return arrive(answer, answer.isNew ? "/settings?isNew=yes" : "/home");
    },
  });
  return (
    <>
      <AppText>{accountTexts.resetCodeSent(waiting.email)}</AppText>
      <TextField label="Code from the email" {...inputs.code} {...form.field("code")} />
      <TextField label="New password" hint={accountTexts.password} {...inputs.newPassword} {...form.field("password")} />
      <AppText color="quiet" className="text-sm">
        {`${accountTexts.newPasswordCounts} You are logged out of Life Pulse on all other devices.`}
      </AppText>
      <FormEnd button="Save and log in" form={form} />
    </>
  );
}

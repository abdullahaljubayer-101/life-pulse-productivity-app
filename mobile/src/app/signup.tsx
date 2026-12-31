import {
  accountTexts,
  codeSentSchema,
  confirmSignUpSchema,
  signUpConfirmedSchema,
  signUpSchema,
  type SignUpConfirmed,
} from "@life-pulse/shared";
import { useState } from "react";
import { sendToApi } from "../api/client.ts";
import { AppText } from "../components/app-text.tsx";
import { FormEnd } from "../components/form-end.tsx";
import { inputs } from "../components/inputs.ts";
import { PageHeader } from "../components/page-header.tsx";
import { Page } from "../components/page.tsx";
import { TextField } from "../components/text-field.tsx";
import { TextLink } from "../components/text-link.tsx";
import { useForm } from "../components/use-form.ts";
import { CodeHelp } from "../features/accounts/code-help.tsx";
import { useWaitingCode, type WaitingCode } from "../features/accounts/waiting-code.ts";
import { useArrive } from "../features/session/use-session.ts";

interface CodeStepProps {
  waiting: WaitingCode;
  waitFor: (code: WaitingCode | null) => void;
}

/** Three steps: name and email, the code, and a password. Somebody with a login from another app skips the last one. */
export default function SignUpScreen() {
  const { waiting, waitFor } = useWaitingCode("sign-up");
  return (
    <Page header={<PageHeader title="Sign up" color="groups" withBack backTo="/" />}>
      {waiting ? <ConfirmSteps key={waiting.codeId} waiting={waiting} waitFor={waitFor} /> : <DetailsForm waitFor={waitFor} />}
    </Page>
  );
}

function DetailsForm({ waitFor }: Pick<CodeStepProps, "waitFor">) {
  const form = useForm({
    first: { name: "", email: "" },
    schema: signUpSchema,
    send: (input) => sendToApi("POST", "/auth/sign-up", codeSentSchema, input),
    onDone: ({ codeId }, input) => waitFor({ codeId, ...input }),
  });
  return (
    <>
      <AppText>{accountTexts.signUp}</AppText>
      <TextField label="Name" {...inputs.name} {...form.field("name")} />
      <TextField label="Email" {...inputs.email} {...form.field("email")} />
      <FormEnd button="Send the code" form={form} />
      <TextLink href="/login" title="You have an account already? Log in" />
    </>
  );
}

function ConfirmSteps({ waiting, waitFor }: CodeStepProps) {
  const arrive = useArrive();
  const [rightCode, setRightCode] = useState<string | null>(null);

  const goOn = (answer: SignUpConfirmed, code: string) => {
    if (answer.next === "choose_password") return setRightCode(code);
    waitFor(null);
    return arrive(answer, "/home");
  };
  const confirm = (input: object) =>
    sendToApi("POST", "/auth/sign-up/confirm", signUpConfirmedSchema, { codeId: waiting.codeId, ...input });

  return (
    <>
      {rightCode ? (
        <PasswordForm send={(password) => confirm({ code: rightCode, password })} onDone={(answer) => goOn(answer, rightCode)} />
      ) : (
        <CodeForm email={waiting.email} send={(code) => confirm({ code })} onDone={goOn} />
      )}
      <CodeHelp path="/auth/sign-up" waiting={waiting} waitFor={waitFor} />
    </>
  );
}

interface StepProps {
  send: (value: string) => Promise<SignUpConfirmed>;
  onDone: (answer: SignUpConfirmed, value: string) => unknown;
}

function CodeForm({ email, send, onDone }: StepProps & { email: string }) {
  const form = useForm({
    first: { code: "" },
    schema: confirmSignUpSchema.pick({ code: true }),
    send: ({ code }) => send(code),
    onDone: (answer, { code }) => onDone(answer, code),
  });
  return (
    <>
      <AppText>{accountTexts.signUpCodeSent(email)}</AppText>
      <TextField label="Code from the email" {...inputs.code} {...form.field("code")} />
      <FormEnd button="Go on" form={form} />
    </>
  );
}

function PasswordForm({ send, onDone }: StepProps) {
  const form = useForm({
    first: { password: "" },
    schema: confirmSignUpSchema.pick({ password: true }).required(),
    send: ({ password }) => send(password),
    onDone: (answer, { password }) => onDone(answer, password),
  });
  return (
    <>
      <AppText accessibilityLiveRegion="polite">The code is right. Now choose a password.</AppText>
      <TextField label="Password" hint={accountTexts.password} {...inputs.newPassword} {...form.field("password")} />
      <FormEnd button="Make my account" form={form} />
    </>
  );
}

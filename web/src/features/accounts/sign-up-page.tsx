import { accountTexts, codeSentSchema, confirmSignUpSchema, signUpConfirmedSchema, signUpSchema, type SignUpConfirmed } from "@life-pulse/shared";
import { useState } from "react";
import { Link } from "react-router";
import { sendToApi } from "../../api/client.ts";
import { FormEnd } from "../../components/form-end.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";
import { useArrive } from "../session/use-session.ts";
import { AccountPage } from "./account-page.tsx";
import { CodeHelp } from "./code-help.tsx";
import { useWaitingCode, type WaitingCode } from "./waiting-code.ts";

interface CodeStepProps {
  waiting: WaitingCode;
  waitFor: (code: WaitingCode | null) => void;
}

/** Three steps: name and email, the code, and a password. Somebody with a login from another app skips the last one. */
export function SignUpPage() {
  const { waiting, waitFor } = useWaitingCode("sign-up");
  return (
    <AccountPage title="Sign up" color="groups">
      {waiting ? <ConfirmSteps key={waiting.codeId} waiting={waiting} waitFor={waitFor} /> : <DetailsForm waitFor={waitFor} />}
    </AccountPage>
  );
}

function DetailsForm({ waitFor }: Pick<CodeStepProps, "waitFor">) {
  const { form, errors, message, isSending } = useForm({
    schema: signUpSchema,
    send: (input) => sendToApi("POST", "/auth/sign-up", codeSentSchema, input),
    onDone: ({ codeId }, input) => waitFor({ codeId, ...input }),
  });
  return (
    <form {...form} className="flex flex-col gap-5">
      <p>{accountTexts.signUp}</p>
      <TextField label="Name" name="name" autoComplete="given-name" error={errors.name} />
      <TextField label="Email" name="email" type="email" autoComplete="email" error={errors.email} />
      <FormEnd button="Send the code" message={message} isSending={isSending} />
      <p>
        You have an account already?{" "}
        <Link to="/login" className="font-medium underline">
          Log in
        </Link>
      </p>
    </form>
  );
}

function ConfirmSteps({ waiting, waitFor }: CodeStepProps) {
  const arrive = useArrive();
  const [rightCode, setRightCode] = useState<string | null>(null);

  const goOn = (answer: SignUpConfirmed, code: string) => {
    if (answer.next === "choose_password") return setRightCode(code);
    waitFor(null);
    return arrive("/home");
  };
  const confirm = (input: object) =>
    sendToApi("POST", "/auth/sign-up/confirm", signUpConfirmedSchema, { codeId: waiting.codeId, ...input });

  return (
    <>
      {rightCode ? (
        <PasswordForm email={waiting.email} send={(password) => confirm({ code: rightCode, password })} onDone={(answer) => goOn(answer, rightCode)} />
      ) : (
        <CodeForm email={waiting.email} send={(code) => confirm({ code })} onDone={goOn} />
      )}
      <CodeHelp path="/auth/sign-up" waiting={waiting} waitFor={waitFor} />
    </>
  );
}

interface StepProps {
  email: string;
  send: (value: string) => Promise<SignUpConfirmed>;
  onDone: (answer: SignUpConfirmed, value: string) => unknown;
}

function CodeForm({ email, send, onDone }: StepProps) {
  const { form, errors, message, isSending } = useForm({
    schema: confirmSignUpSchema.pick({ code: true }),
    send: ({ code }) => send(code),
    onDone: (answer, { code }) => onDone(answer, code),
  });
  return (
    <form {...form} className="flex flex-col gap-5">
      <p>{accountTexts.signUpCodeSent(email)}</p>
      <TextField label="Code from the email" name="code" inputMode="numeric" autoComplete="one-time-code" error={errors.code} />
      <FormEnd button="Go on" message={message} isSending={isSending} />
    </form>
  );
}

function PasswordForm({ email, send, onDone }: StepProps) {
  const { form, errors, message, isSending } = useForm({
    schema: confirmSignUpSchema.pick({ password: true }).required(),
    send: ({ password }) => send(password),
    onDone: (answer, { password }) => onDone(answer, password),
  });
  return (
    <form {...form} className="flex flex-col gap-5">
      <p role="status">The code is right. Now choose a password.</p>
      {/* A password manager saves it together with the new password. */}
      <input type="hidden" name="username" autoComplete="username" value={email} readOnly />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint={accountTexts.password}
        error={errors.password}
        autoFocus
      />
      <FormEnd button="Make my account" message={message} isSending={isSending} />
    </form>
  );
}

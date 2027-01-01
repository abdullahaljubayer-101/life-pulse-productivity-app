import { signedInSchema, signInSchema } from "@life-pulse/shared";
import { sendToApi } from "../api/client.ts";
import { FormEnd } from "../components/form-end.tsx";
import { inputs } from "../components/inputs.ts";
import { PageHeader } from "../components/page-header.tsx";
import { Page } from "../components/page.tsx";
import { TextField } from "../components/text-field.tsx";
import { TextLink } from "../components/text-link.tsx";
import { useForm } from "../components/use-form.ts";
import { WaitingNotice } from "../features/session/waiting-notice.tsx";
import { useArrive } from "../features/session/use-session.ts";

export default function LogInScreen() {
  const arrive = useArrive();
  const form = useForm({
    first: { email: "", password: "" },
    schema: signInSchema,
    send: (input) => sendToApi("POST", "/auth/sign-in", signedInSchema, input),
    // Somebody with a login from another app has no name here yet.
    onDone: (answer) => arrive(answer, answer.isNew ? "/settings?isNew=yes" : "/home"),
  });
  return (
    <Page header={<PageHeader title="Log in" color="quietSurface" withBack backTo="/" />}>
      <WaitingNotice />
      <TextField label="Email" {...inputs.email} {...form.field("email")} />
      <TextField label="Password" {...inputs.password} {...form.field("password")} />
      <FormEnd button="Log in" form={form} />
      <TextLink href="/forgot" title="Forgot your password?" />
      <TextLink href="/signup" title="You have no account yet? Sign up" />
    </Page>
  );
}

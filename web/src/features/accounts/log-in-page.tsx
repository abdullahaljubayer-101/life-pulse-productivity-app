import { accountTexts, signedInSchema, signInSchema } from "@life-pulse/shared";
import { Link, useLocation } from "react-router";
import { sendToApi } from "../../api/client.ts";
import { FormEnd } from "../../components/form-end.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";
import { useArrive, type PageState } from "../session/use-session.ts";
import { AccountPage } from "./account-page.tsx";

export function LogInPage() {
  const arrive = useArrive();
  const { from } = (useLocation().state ?? {}) as PageState;
  const { form, errors, message, isSending } = useForm({
    schema: signInSchema,
    send: (input) => sendToApi("POST", "/auth/sign-in", signedInSchema, input),
    // Somebody with a login from another app has no name here yet.
    onDone: ({ isNew }) => (isNew ? arrive("/settings", { notice: accountTexts.newHere }) : arrive(from ?? "/home")),
  });
  return (
    <AccountPage title="Log in" color="quietSurface">
      <form {...form} className="flex flex-col gap-5">
        <TextField label="Email" name="email" type="email" autoComplete="username" error={errors.email} />
        <TextField label="Password" name="password" type="password" autoComplete="current-password" error={errors.password} />
        <FormEnd button="Log in" message={message} isSending={isSending} />
        <p>
          <Link to="/forgot" className="font-medium underline">
            Forgot your password?
          </Link>
        </p>
        <p>
          You have no account yet?{" "}
          <Link to="/signup" className="font-medium underline">
            Sign up
          </Link>
        </p>
      </form>
    </AccountPage>
  );
}

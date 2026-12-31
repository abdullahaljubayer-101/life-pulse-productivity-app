import {
  accountTexts,
  currencies,
  doneSchema,
  nameSchema,
  profileSchema,
  timeZoneChoices,
  type ChangeProfile,
  type Currency,
  type Theme,
} from "@life-pulse/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useLocation } from "react-router";
import { z } from "zod";
import { sendToApi } from "../../api/client.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Button, ButtonLink } from "../../components/button.tsx";
import { ChoiceRow } from "../../components/choice-row.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { Notice } from "../../components/notice.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { SelectField } from "../../components/select-field.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";
import { LogOutButton } from "../session/log-out-button.tsx";
import { saveProfile } from "../session/session.ts";
import { useLeave, useProfile, type PageState } from "../session/use-session.ts";
import { DownloadButton } from "./download-button.tsx";
import { PhotoPart } from "./photo-part.tsx";

const themeChoices: { value: Theme; name: string }[] = [
  { value: "system", name: "Like my device" },
  { value: "light", name: "Light" },
  { value: "dark", name: "Dark" },
];
const currencyChoices = Object.entries(currencies).map(([value, { name, sign }]) => ({ value, name: `${name} (${sign})` }));

export function SettingsPage() {
  usePageTitle("Settings");
  const { notice } = (useLocation().state ?? {}) as PageState;
  const profile = useProfile();

  return (
    <>
      <PageHeader title="Settings" color="quietSurface">
        <p className="wrap-anywhere">{profile.demo ? accountTexts.demoPerson : profile.email}</p>
      </PageHeader>
      {notice && <Notice>{notice}</Notice>}
      <div className="grid items-start gap-8 px-1 lg:grid-cols-2 lg:gap-x-12">
        <Part title="Profile">
          <PhotoPart />
          <NameForm />
        </Part>
        <LooksPart />
        <Part title="Notifications">
          <p className="text-quiet-text">{accountTexts.notYet}</p>
        </Part>
        <Part title="My data">
          <p className="text-quiet-text">{accountTexts.exportHint}</p>
          <DownloadButton />
        </Part>
        {profile.demo ? <DemoAccountPart /> : <AccountPart />}
      </div>
    </>
  );
}

function NameForm() {
  const { name } = useProfile();
  const queryClient = useQueryClient();
  const { form, errors, message, isSending, isDone } = useForm({
    schema: z.object({ name: nameSchema }),
    send: (change) => sendToApi("PATCH", "/me", profileSchema, change),
    onDone: (profile) => saveProfile(queryClient, profile),
  });
  return (
    <form {...form} className="flex flex-col gap-3">
      <TextField label="Name" name="name" autoComplete="given-name" defaultValue={name} error={errors.name} />
      {message && <ErrorText>{message}</ErrorText>}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={isSending}>
          Save the name
        </Button>
        <span role="status">{isDone && "Saved."}</span>
      </div>
    </form>
  );
}

/** Each choice is saved at once, and shows at once. If it could not be saved, it goes back. */
function LooksPart() {
  const profile = useProfile();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (change: ChangeProfile) => sendToApi("PATCH", "/me", profileSchema, change),
    onMutate: (change) => saveProfile(queryClient, { ...profile, ...change }),
    onSuccess: (saved) => saveProfile(queryClient, saved),
    onError: () => saveProfile(queryClient, profile),
  });
  const { theme, currency, timeZone } = profile;

  return (
    <Part title="Look and region">
      <ChoiceRow label="Theme" choices={themeChoices} value={theme} onChange={(value) => save.mutate({ theme: value })} />
      <SelectField
        label="Currency"
        choices={currencyChoices}
        value={currency}
        onChange={(event) => save.mutate({ currency: event.target.value as Currency })}
      />
      <SelectField
        label="Time zone"
        hint={accountTexts.timeThere(timeZone, new Date())}
        choices={timeZoneChoices(timeZone)}
        value={timeZone}
        onChange={(event) => save.mutate({ timeZone: event.target.value })}
      />
      {save.error ? <ErrorText>{save.error.message}</ErrorText> : <p role="status">{save.isSuccess && "Saved."}</p>}
    </Part>
  );
}

function DemoAccountPart() {
  return (
    <Part title="Account">
      <p className="text-quiet-text">{accountTexts.demoAccount}</p>
      <div className="flex flex-wrap gap-2.5">
        <ButtonLink to="/signup" look="groups">
          Sign up
        </ButtonLink>
        <ButtonLink to="/settings/emails" look="quiet">
          See the emails
        </ButtonLink>
      </div>
    </Part>
  );
}

function AccountPart() {
  const leave = useLeave();
  const logOutEverywhere = useMutation({
    mutationFn: () => sendToApi("POST", "/auth/sign-out-everywhere", doneSchema),
    onSuccess: () => leave(accountTexts.loggedOutEverywhere),
  });
  return (
    <Part title="Account">
      <div className="flex flex-wrap gap-2.5">
        <LogOutButton />
        <ButtonLink to="/settings/password" look="quiet">
          Change password
        </ButtonLink>
      </div>
      <p className="text-quiet-text">{accountTexts.logOutEverywhere}</p>
      <div className="flex flex-wrap gap-2.5">
        <Button look="quiet" disabled={logOutEverywhere.isPending} onClick={() => logOutEverywhere.mutate()}>
          Log out on all devices
        </Button>
        <ButtonLink to="/settings/delete" look="quiet" className="text-error">
          Delete account
        </ButtonLink>
      </div>
      {logOutEverywhere.error && <ErrorText>{logOutEverywhere.error.message}</ErrorText>}
    </Part>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-4">
      <h2 className="text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

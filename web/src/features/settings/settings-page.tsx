import {
  accountTexts,
  blockTexts,
  currencies,
  doneSchema,
  moneyTexts,
  nameSchema,
  planTexts,
  profileSchema,
  timeZoneChoices,
  type Currency,
  type Theme,
} from "@life-pulse/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "react-router";
import { z } from "zod";
import { sendToApi } from "../../api/client.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Button, ButtonLink } from "../../components/button.tsx";
import { ChoiceRow } from "../../components/choice-row.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { Notice } from "../../components/notice.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { Part } from "../../components/part.tsx";
import { SelectField } from "../../components/select-field.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";
import { LogOutButton } from "../session/log-out-button.tsx";
import { saveProfile } from "../session/session.ts";
import { useLeave, useProfile, type PageState } from "../session/use-session.ts";
import { DownloadButton } from "./download-button.tsx";
import { PhotoPart } from "./photo-part.tsx";
import { SamplesPart } from "./samples-part.tsx";
import { useChangeProfile } from "./use-change-profile.ts";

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
        <Part title="Categories">
          <p className="text-quiet-text">{planTexts.categories}</p>
          <ButtonLink to="/settings/categories" look="outline" className="self-start">
            Change the categories
          </ButtonLink>
        </Part>
        <Part title="Blocked people">
          <p className="text-quiet-text">{blockTexts.about}</p>
          <ButtonLink to="/settings/blocked" look="outline" className="self-start">
            See the blocked people
          </ButtonLink>
        </Part>
        <SamplesPart />
        <Part title="Reminders">
          <p className="text-quiet-text">{accountTexts.reminders}</p>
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
    onDone: (saved) => saveProfile(queryClient, saved, ["name"]),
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

function LooksPart() {
  const { theme, currency, timeZone } = useProfile();
  const save = useChangeProfile();

  return (
    <Part title="Look and region">
      <ChoiceRow label="Theme" choices={themeChoices} value={theme} onChange={(value) => save.mutate({ theme: value })} />
      <SelectField
        label="Currency"
        hint={moneyTexts.currency}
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
      <p role="status">{save.isSuccess && "Saved."}</p>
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
        <ButtonLink to="/settings/delete" look="quiet-danger">
          Delete account
        </ButtonLink>
      </div>
      {logOutEverywhere.error && <ErrorText>{logOutEverywhere.error.message}</ErrorText>}
    </Part>
  );
}

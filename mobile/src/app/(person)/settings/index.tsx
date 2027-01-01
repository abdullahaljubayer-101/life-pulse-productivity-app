import {
  accountTexts,
  blockTexts,
  cityOf,
  currencies,
  doneSchema,
  nameSchema,
  planTexts,
  profileSchema,
  type Theme,
} from "@life-pulse/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { View } from "react-native";
import { z } from "zod";
import { sendToApi } from "../../../api/client.ts";
import { AppText } from "../../../components/app-text.tsx";
import { Button } from "../../../components/button.tsx";
import { ChoiceRow } from "../../../components/choice-row.tsx";
import { ErrorText } from "../../../components/error-text.tsx";
import { inputs } from "../../../components/inputs.ts";
import { Notice } from "../../../components/notice.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { Part } from "../../../components/part.tsx";
import { TextField } from "../../../components/text-field.tsx";
import { TextLink } from "../../../components/text-link.tsx";
import { useForm } from "../../../components/use-form.ts";
import { RemindersOff } from "../../../features/notifications/reminders-off.tsx";
import { LeaveButton } from "../../../features/session/leave-button.tsx";
import { LogOutButton } from "../../../features/session/log-out-button.tsx";
import { saveProfile } from "../../../features/session/session.ts";
import { useLeave, useProfile } from "../../../features/session/use-session.ts";
import { ExportButton } from "../../../features/settings/export-button.tsx";
import { PhotoPart } from "../../../features/settings/photo-part.tsx";
import { SamplesPart } from "../../../features/settings/samples-part.tsx";
import { SettingRow } from "../../../features/settings/setting-row.tsx";
import { useChangeProfile } from "../../../features/settings/use-change-profile.ts";

const themeChoices: { value: Theme; name: string }[] = [
  { value: "system", name: "Like my phone" },
  { value: "light", name: "Light" },
  { value: "dark", name: "Dark" },
];

export default function SettingsScreen() {
  const profile = useProfile();
  const { isNew } = useLocalSearchParams();

  const header = (
    <PageHeader title="Settings" color="quietSurface" withBack about={profile.demo ? accountTexts.demoPerson : profile.email} />
  );
  return (
    <Page header={header}>
      {isNew && <Notice>{accountTexts.newHere}</Notice>}
      <Part title="Profile">
        <PhotoPart />
        <NameForm />
      </Part>
      <LooksPart />
      <Part title="Categories">
        <AppText color="quiet">{planTexts.categories}</AppText>
        <TextLink href="/settings/categories" title="Change the categories" />
      </Part>
      <Part title="Blocked people">
        <AppText color="quiet">{blockTexts.about}</AppText>
        <TextLink href="/settings/blocked" title="See the blocked people" />
      </Part>
      <SamplesPart />
      <Part title="Reminders">
        <AppText color="quiet">{accountTexts.reminders}</AppText>
        <RemindersOff />
      </Part>
      <Part title="My data">
        <AppText color="quiet">{accountTexts.exportHint}</AppText>
        <ExportButton />
      </Part>
      {profile.demo ? <DemoAccountPart /> : <AccountPart />}
      <View>
        <TextLink href="/phone" title="What works on this phone" />
        <TextLink href="/design" title="Look at the building blocks" />
      </View>
    </Page>
  );
}

function NameForm() {
  const { name } = useProfile();
  const queryClient = useQueryClient();
  const form = useForm({
    first: { name },
    schema: z.object({ name: nameSchema }),
    send: (change) => sendToApi("PATCH", "/me", profileSchema, change),
    onDone: (saved) => saveProfile(queryClient, saved, ["name"]),
  });
  return (
    <>
      <TextField label="Name" {...inputs.name} {...form.field("name")} />
      {form.message && <ErrorText>{form.message}</ErrorText>}
      <View className="flex-row flex-wrap items-center gap-4">
        <Button title="Save the name" disabled={form.isSending} onPress={form.submit} />
        <AppText accessibilityLiveRegion="polite">{form.isDone ? "Saved." : ""}</AppText>
      </View>
    </>
  );
}

function LooksPart() {
  const { theme, currency, timeZone } = useProfile();
  const save = useChangeProfile();
  return (
    <Part title="Look and region">
      <ChoiceRow label="Theme" choices={themeChoices} value={theme} onChange={(value) => save.mutate({ theme: value })} />
      <SettingRow title="Currency" value={`${currencies[currency].name} (${currencies[currency].sign})`} href="/settings/currency" />
      <SettingRow title="Time zone" value={cityOf(timeZone)} href="/settings/time-zone" />
      <AppText color="quiet" className="text-sm">
        {accountTexts.timeThere(timeZone, new Date())}
      </AppText>
    </Part>
  );
}

function DemoAccountPart() {
  const router = useRouter();
  return (
    <Part title="Account">
      <AppText color="quiet">{accountTexts.demoAccount}</AppText>
      <View className="flex-row flex-wrap gap-2.5">
        <Button title="Sign up" role="link" look="groups" onPress={() => router.push("/signup")} />
        <Button title="See the emails" role="link" look="quiet" onPress={() => router.push("/settings/emails")} />
        <LogOutButton />
      </View>
    </Part>
  );
}

function AccountPart() {
  const router = useRouter();
  const { passwordChanged } = useLocalSearchParams();
  const leave = useLeave();
  const logOutEverywhere = async () => {
    await sendToApi("POST", "/auth/sign-out-everywhere", doneSchema);
    await leave(accountTexts.loggedOutEverywhere);
  };
  return (
    <Part title="Account">
      {/* The page is still scrolled down to here, so at the top nobody would see it. */}
      {passwordChanged && <Notice>{accountTexts.passwordChanged}</Notice>}
      <View className="flex-row flex-wrap gap-2.5">
        <LogOutButton />
        <Button title="Change password" role="link" look="quiet" onPress={() => router.push("/settings/password")} />
      </View>
      <AppText color="quiet">{accountTexts.logOutEverywhere}</AppText>
      <View className="flex-row flex-wrap gap-2.5">
        <LeaveButton title="Log out on all devices" look="quiet" leave={logOutEverywhere} />
        <Button title="Delete account" role="link" look="quiet" onPress={() => router.push("/settings/delete")} />
      </View>
    </Part>
  );
}

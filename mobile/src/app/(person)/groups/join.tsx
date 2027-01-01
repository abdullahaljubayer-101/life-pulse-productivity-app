import { groupPageSchema, groupTexts, inviteAddress, invitePreviewSchema, joinGroupSchema, siteUrl, type InvitePreview } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";
import { getFromApi, sendToApi } from "../../../api/client.ts";
import { AppText } from "../../../components/app-text.tsx";
import { Button } from "../../../components/button.tsx";
import { ErrorText } from "../../../components/error-text.tsx";
import { FormEnd } from "../../../components/form-end.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { TextField } from "../../../components/text-field.tsx";
import { useForm } from "../../../components/use-form.ts";
import { askApi } from "../../../features/groups/ask-api.ts";
import { useProfile } from "../../../features/session/use-session.ts";

/** A code from somebody shows the group first, and only the next tap joins it. */
export default function JoinGroupScreen() {
  const [found, setFound] = useState<{ code: string; invite: InvitePreview } | null>(null);
  const form = useForm({
    first: { code: "" },
    schema: joinGroupSchema,
    send: async ({ code }) => ({ code, invite: await getFromApi(`/invites/${code}`, invitePreviewSchema) }),
    onDone: setFound,
  });
  return (
    <Page header={<PageHeader title="Join a group" color="groups" withBack backTo="/groups" />}>
      {found ? (
        <Invitation {...found} onBack={() => setFound(null)} />
      ) : (
        <>
          <AppText>{groupTexts.haveCode}</AppText>
          <TextField label="Code or link" autoCapitalize="characters" autoCorrect={false} autoComplete="off" {...form.field("code")} />
          <FormEnd button="Go on" form={form} />
        </>
      )}
    </Page>
  );
}

function Invitation({ code, invite, onBack }: { code: string; invite: InvitePreview; onBack: () => void }) {
  const router = useRouter();
  const { name } = useProfile();
  const join = useMutation({
    mutationFn: () => askApi(() => sendToApi("POST", "/invites/join", groupPageSchema, { code })),
    onSuccess: ({ group }) => router.replace(`/groups/${group.id}/chat`),
  });
  return (
    <View className="gap-4">
      <AppText accessibilityRole="header" weight="semibold" className="text-3xl">
        {invite.name}
      </AppText>
      <AppText>{groupTexts.invited(invite.memberCount)}</AppText>
      {invite.isDemo ? (
        <>
          <AppText color="quiet">{groupTexts.demoInBrowser}</AppText>
          <Button title="Open in the browser" onPress={() => void Linking.openURL(inviteAddress(siteUrl, code))} />
        </>
      ) : (
        <>
          <AppText color="quiet">{groupTexts.seenByMembers}</AppText>
          {join.error && <ErrorText>{join.error.message}</ErrorText>}
          <Button title={join.isPending ? "One moment" : `Join as ${name}`} disabled={join.isPending || join.isSuccess} onPress={() => join.mutate()} />
        </>
      )}
      <Button title="Enter another code" look="quiet" disabled={join.isPending} onPress={onBack} />
    </View>
  );
}

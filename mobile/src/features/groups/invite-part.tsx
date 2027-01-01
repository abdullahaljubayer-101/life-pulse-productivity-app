import { groupTexts, inviteAddress, inviteSchema, nothingSchema, showInviteCode, siteUrl, type GroupPage } from "@life-pulse/shared";
import { Link2, Share2 } from "lucide-react-native";
import { Share } from "react-native";
import { sendToApi } from "../../api/client.ts";
import { AppText } from "../../components/app-text.tsx";
import { AskFirst } from "../../components/ask-first.tsx";
import { Block } from "../../components/block.tsx";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { Part } from "../../components/part.tsx";
import { useProfile } from "../session/use-session.ts";
import { useGroupChange } from "./ask-api.ts";

export function InvitePart({ page: { group, invite, canInvite } }: { page: GroupPage }) {
  const { timeZone } = useProfile();
  const make = useGroupChange(group.id, { ask: () => sendToApi("PUT", `/groups/${group.id}/invite`, inviteSchema) });
  const end = useGroupChange(group.id, { ask: () => sendToApi("DELETE", `/groups/${group.id}/invite`, nothingSchema) });

  if (!canInvite) {
    return (
      <Part title="Invite people">
        <AppText color="quiet">{groupTexts.sampleGroup}</AppText>
      </Part>
    );
  }
  if (!invite) {
    return (
      <Part title="Invite people">
        <AppText color="quiet">{groupTexts.noLink}</AppText>
        {make.error && <ErrorText>{make.error.message}</ErrorText>}
        <Button title={make.isPending ? "One moment" : "Make a link"} icon={Link2} disabled={make.isPending} onPress={() => make.mutate()} className="self-start" />
      </Part>
    );
  }
  const address = inviteAddress(siteUrl, invite.code);
  return (
    <Part title="Invite people">
      <Block color="quietSurface" className="gap-3">
        <AppText selectable weight="medium">
          {address}
        </AppText>
        <AppText>{`Code: ${showInviteCode(invite.code)}`}</AppText>
        {/* The list of the phone can copy it, too. */}
        <Button title="Share the link" icon={Share2} onPress={() => void Share.share({ message: address })} className="self-start" />
        <AppText color="quiet" className="text-sm">
          {groupTexts.link(invite.expiresAt, timeZone, new Date())}
        </AppText>
      </Block>
      {group.isOwner && (
        <AskFirst
          button="End the link"
          question={<AppText>{groupTexts.endLink}</AppText>}
          confirm="End the link"
          isSending={end.isPending}
          error={end.error}
          onConfirm={() => end.mutate()}
        />
      )}
    </Part>
  );
}

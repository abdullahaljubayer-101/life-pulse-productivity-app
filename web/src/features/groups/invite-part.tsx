import { groupTexts, inviteAddress, inviteSchema, nothingSchema, showInviteCode, type GroupPage } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { Link2 } from "lucide-react";
import { sendToApi } from "../../api/client.ts";
import { AskFirst } from "../../components/ask-first.tsx";
import { Block } from "../../components/block.tsx";
import { Button } from "../../components/button.tsx";
import { CopyButton } from "../../components/copy-button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { Part } from "../../components/part.tsx";
import { useRefreshPlans } from "../plans/plans.ts";
import { useProfile } from "../session/use-session.ts";

export function InvitePart({ page: { group, invite, canInvite } }: { page: GroupPage }) {
  const { timeZone } = useProfile();
  const refresh = useRefreshPlans();
  const make = useMutation({ mutationFn: () => sendToApi("PUT", `/groups/${group.id}/invite`, inviteSchema), onSuccess: refresh });
  const end = useMutation({ mutationFn: () => sendToApi("DELETE", `/groups/${group.id}/invite`, nothingSchema), onSuccess: refresh });

  if (!canInvite) return <Part title="Invite people">{<p className="text-quiet-text">{groupTexts.sampleGroup}</p>}</Part>;
  if (!invite) {
    return (
      <Part title="Invite people">
        <p className="text-quiet-text">{groupTexts.noLink}</p>
        {make.error && <ErrorText>{make.error.message}</ErrorText>}
        <Button className="self-start" disabled={make.isPending} onClick={() => make.mutate()}>
          <Link2 aria-hidden size={20} />
          {make.isPending ? "One moment" : "Make a link"}
        </Button>
      </Part>
    );
  }
  const address = inviteAddress(window.location.origin, invite.code);
  return (
    <Part title="Invite people">
      <Block color="quietSurface" className="flex flex-col gap-3">
        <p className="font-medium break-all">{address}</p>
        <p className="text-sm">
          Code: <span className="font-semibold">{showInviteCode(invite.code)}</span>
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <CopyButton text={address} name="Copy the link" />
        </div>
        <p className="text-sm text-quiet-text">{groupTexts.link(invite.expiresAt, timeZone, new Date())}</p>
      </Block>
      {group.isOwner && (
        <AskFirst
          button="End the link"
          question={<p>{groupTexts.endLink}</p>}
          confirm="End the link"
          isSending={end.isPending}
          error={end.error}
          onConfirm={() => end.mutate()}
        />
      )}
    </Part>
  );
}

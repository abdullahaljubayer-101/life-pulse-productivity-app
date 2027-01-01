import { groupPageSchema, groupTexts, invitePreviewSchema, joinDemoSchema, joinedDemoSchema, joinGroupSchema, type InvitePreview } from "@life-pulse/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2Off } from "lucide-react";
import { useNavigate, useParams } from "react-router";
import { getFromApi, sendToApi } from "../../api/client.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Button, ButtonLink } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { FormEnd } from "../../components/form-end.tsx";
import { Loading } from "../../components/loading.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";
import { AccountPage } from "../accounts/account-page.tsx";
import { plansKey } from "../plans/plans.ts";
import { useSession } from "../session/use-session.ts";
import { openGuestPage } from "./open-guest-page.ts";
import { keepInvite } from "./waiting-invite.ts";

/** What an invite link opens, also for somebody without an account. Without a code in the address, it asks for one. */
export function JoinPage() {
  usePageTitle("Join a group");
  const { code } = useParams();
  return (
    <AccountPage title="Join a group" color="groups" isForAll>
      {code ? <Invited key={code} code={code} /> : <CodeForm />}
    </AccountPage>
  );
}

function CodeForm() {
  const navigate = useNavigate();
  const { form, errors, message, isSending } = useForm({
    schema: joinGroupSchema,
    send: ({ code }) => Promise.resolve(code),
    onDone: (code) => navigate(`/join/${code}`),
  });
  return (
    <form {...form} className="flex flex-col gap-5">
      <p>{groupTexts.haveCode}</p>
      <TextField label="Code or link" name="code" autoCapitalize="characters" autoComplete="off" error={errors.code} />
      <FormEnd button="Go on" message={message} isSending={isSending} />
    </form>
  );
}

function Invited({ code }: { code: string }) {
  const { data, error } = useQuery({
    queryKey: ["invite", code],
    queryFn: () => getFromApi(`/invites/${encodeURIComponent(code)}`, invitePreviewSchema),
  });
  if (data) return <Invitation code={code} invite={data} />;
  if (!error) return <Loading text="Looking for the group" />;
  return (
    <StateMessage icon={Link2Off} title="You cannot join with this link" text={error.message} isNews>
      <ButtonLink to="/join" look="quiet">
        Enter another code
      </ButtonLink>
    </StateMessage>
  );
}

function Invitation({ code, invite }: { code: string; invite: InvitePreview }) {
  const { data: session } = useSession();
  const profile = session?.profile;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const join = useMutation({
    mutationFn: () => sendToApi("POST", "/invites/join", groupPageSchema, { code }),
    onSuccess: async ({ group }) => {
      await queryClient.invalidateQueries({ queryKey: plansKey, refetchType: "all" });
      await navigate(`/groups/${group.id}/chat`, { replace: true });
    },
  });
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2 className="text-3xl font-semibold wrap-anywhere">{invite.name}</h2>
        <p>{groupTexts.invited(invite.memberCount)}</p>
      </div>
      {invite.isDemo ? (
        <GuestForm code={code} otherName={profile?.name} />
      ) : !session ? (
        <Loading text="One moment" />
      ) : profile ? (
        <>
          <p className="text-quiet-text">{groupTexts.seenByMembers}</p>
          {join.error && <ErrorText>{join.error.message}</ErrorText>}
          <Button className="min-h-14 text-lg" disabled={join.isPending || join.isSuccess} onClick={() => join.mutate()}>
            {join.isPending ? "One moment" : `Join as ${profile.name}`}
          </Button>
          <ButtonLink to="/groups" look="quiet">
            Not now
          </ButtonLink>
        </>
      ) : (
        <>
          <p className="text-quiet-text">{groupTexts.joinNeedsAccount}</p>
          {/* The link waits in this tab, so the person comes back to it. */}
          <div className="grid grid-pair gap-2.5" onClickCapture={() => keepInvite(code)}>
            <ButtonLink to="/signup" className="min-h-14">
              Sign up
            </ButtonLink>
            <ButtonLink to="/login" look="quiet" className="min-h-14">
              Log in
            </ButtonLink>
          </div>
        </>
      )}
    </div>
  );
}

/** Somebody else can be logged in here, and stays so: the guest gets a cookie and pages of their own. */
function GuestForm({ code, otherName }: { code: string; otherName: string | undefined }) {
  const { form, errors, message, isSending, isDone } = useForm({
    schema: joinDemoSchema.pick({ name: true }),
    send: ({ name }) => sendToApi("POST", "/demo/join", joinedDemoSchema, { code, name, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }, true),
    onDone: ({ groupId }) => openGuestPage(groupId),
  });
  return (
    <form {...form} className="flex flex-col gap-5">
      <p className="text-quiet-text">
        {groupTexts.joinAsGuest} {otherName && groupTexts.besideYou(otherName)}
      </p>
      <TextField label="Your name" name="name" defaultValue="Guest" maxLength={60} autoComplete="given-name" error={errors.name} />
      <FormEnd button="Join as a guest" message={message} isSending={isSending || isDone} />
    </form>
  );
}

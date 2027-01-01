import { blockTexts, chatTexts, reactionEmojis, type ChatRoom, type Message } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import type { ButtonLook } from "../../components/button-look.ts";
import { Button } from "../../components/button.tsx";
import { EmailCard } from "../../components/email-card.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { useIsGuest, useProfile } from "../session/use-session.ts";
import { useBlocking } from "./use-blocks.ts";

interface MessageActionsProps {
  message: Message;
  isMine: boolean;
  name: string;
  room: ChatRoom;
  onClose: () => void;
  onAnswer: () => void;
  onEdit: (() => void) | undefined;
  /** The messages of this person are gone from the page now. */
  onBlock: (name: string) => void;
  canDelete: boolean;
}

/** What somebody can do with a message, below it. Whatever cannot be taken back with one tap asks first. */
export function MessageActions({ message, isMine, name, room, onClose, onAnswer, onEdit, onBlock, canDelete }: MessageActionsProps) {
  const { id, author, reactions } = message;
  const { id: myId } = useProfile();
  // A guest is here for a day at most, and has no settings to take it back.
  const canBlock = !useIsGuest();
  const [asked, setAsked] = useState<"delete" | "block" | "report" | null>(null);
  const react = useMutation({
    mutationFn: ({ emoji, isOn }: { emoji: (typeof reactionEmojis)[number]; isOn: boolean }) => room.react(id, emoji, isOn),
    onSuccess: onClose,
  });
  const remove = useMutation({ mutationFn: () => room.remove(id), onSuccess: onClose });
  const report = useMutation({ mutationFn: () => room.report(id) });
  const blocking = useBlocking();
  const ask = (what: typeof asked) => {
    for (const one of [react, remove, report, blocking]) one.reset();
    setAsked(what);
  };
  const error = react.error ?? remove.error ?? report.error ?? blocking.error;
  const goBack = () => ask(null);

  const block = () => author && blocking.mutate({ person: author, isBlocked: true }, { onSuccess: () => onBlock(name) });
  return (
    <div role="group" aria-label="What to do with the message" className="my-2 flex max-w-full flex-col gap-3 rounded-block bg-quiet-surface p-4">
      {error && <ErrorText>{error.message}</ErrorText>}
      {asked === "delete" && (
        <Question text={isMine ? chatTexts.deleteOwn : chatTexts.deleteOther(name)} yes="Delete the message" look="danger" isPending={remove.isPending} onYes={() => remove.mutate()} onNo={goBack} />
      )}
      {asked === "block" && <Question text={blockTexts.block(name)} yes={`Block ${name}`} look="danger" isPending={blocking.isPending} onYes={block} onNo={goBack} />}
      {asked === "report" &&
        (report.data ? (
          <>
            <p role="status">{report.data.isSent ? blockTexts.reported : blockTexts.reportedShown}</p>
            {report.data.email && <EmailCard email={report.data.email} />}
            <div className="flex flex-wrap gap-2.5">
              <Button autoFocus onClick={onClose}>
                Close
              </Button>
              {canBlock && (
                <Button look="outline" onClick={() => ask("block")}>
                  Block {name}
                </Button>
              )}
            </div>
          </>
        ) : (
          <Question text={blockTexts.report(name)} yes="Report the message" isPending={report.isPending} onYes={() => report.mutate()} onNo={goBack} />
        ))}
      {asked === null && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {reactionEmojis.map((emoji, place) => {
              const isOn = reactions.some((one) => one.emoji === emoji && one.people.includes(myId));
              return (
                <button
                  key={emoji}
                  type="button"
                  autoFocus={place === 0}
                  aria-pressed={isOn}
                  aria-label={`React with ${emoji}`}
                  disabled={react.isPending}
                  onClick={() => react.mutate({ emoji, isOn: !isOn })}
                  className={`flex size-11 cursor-pointer items-center justify-center rounded-full border-2 bg-background text-xl ${isOn ? "border-text" : "border-transparent"}`}
                >
                  {emoji}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button onClick={onAnswer}>Answer</Button>
            {onEdit && (
              <Button look="outline" onClick={onEdit}>
                Change
              </Button>
            )}
            {!isMine && author && (
              <>
                <Button look="outline" onClick={() => ask("report")}>
                  Report
                </Button>
                {canBlock && (
                  <Button look="outline" onClick={() => ask("block")}>
                    Block {name}
                  </Button>
                )}
              </>
            )}
            {canDelete && (
              <Button look="outline" className="border-error! text-error!" onClick={() => ask("delete")}>
                Delete
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

interface QuestionProps {
  text: string;
  yes: string;
  look?: ButtonLook;
  isPending: boolean;
  onYes: () => void;
  onNo: () => void;
}
function Question({ text, yes, look, isPending, onYes, onNo }: QuestionProps) {
  return (
    <>
      <p>{text}</p>
      <div className="flex flex-wrap gap-2.5">
        <Button autoFocus {...(look && { look })} disabled={isPending} onClick={onYes}>
          {isPending ? "One moment" : yes}
        </Button>
        <Button look="outline" disabled={isPending} onClick={onNo}>
          Go back
        </Button>
      </div>
    </>
  );
}

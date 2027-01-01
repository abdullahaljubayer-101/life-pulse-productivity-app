import { blockTexts, chatTexts, reactionEmojis, type Blocked, type ChatRoom, type Message, type ReactionEmoji } from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { Button, type ButtonLook } from "../../components/button.tsx";
import { EmailCard } from "../../components/email-card.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { useProfile } from "../session/use-session.ts";

interface MessageActionsProps {
  message: Message;
  isMine: boolean;
  name: string;
  room: ChatRoom;
  onClose: () => void;
  onAnswer: () => void;
  onEdit: (() => void) | undefined;
  /** Works at once, also without internet. Then this message is gone from the page. */
  onBlock: (person: Blocked) => void;
  canDelete: boolean;
}

/** What somebody can do with a message, below it. Whatever cannot be taken back with one tap asks first. */
export function MessageActions({ message, isMine, name, room, onClose, onAnswer, onEdit, onBlock, canDelete }: MessageActionsProps) {
  const { id, author, reactions } = message;
  const { id: myId } = useProfile();
  const [asked, setAsked] = useState<"delete" | "block" | "report" | null>(null);
  const react = useMutation({ mutationFn: ({ emoji, isOn }: { emoji: ReactionEmoji; isOn: boolean }) => room.react(id, emoji, isOn), onSuccess: onClose });
  const remove = useMutation({ mutationFn: () => room.remove(id), onSuccess: onClose });
  const report = useMutation({ mutationFn: () => room.report(id) });
  const ask = (what: typeof asked) => {
    for (const one of [react, remove, report]) one.reset();
    setAsked(what);
  };
  const error = react.error ?? remove.error ?? report.error;
  const goBack = () => ask(null);
  return (
    <View testID="message-actions" className="my-2 w-full gap-3 rounded-block bg-quiet-surface p-4">
      {error && <ErrorText>{error.message}</ErrorText>}
      {asked === "delete" && (
        <Question text={isMine ? chatTexts.deleteOwn : chatTexts.deleteOther(name)} yes="Delete the message" look="danger" isPending={remove.isPending} onYes={() => remove.mutate()} onNo={goBack} />
      )}
      {asked === "block" && author && (
        <Question text={blockTexts.block(name)} yes={`Block ${name}`} look="danger" isPending={false} onYes={() => onBlock({ id: author.id, name })} onNo={goBack} />
      )}
      {asked === "report" &&
        (report.data ? (
          <>
            <AppText accessibilityLiveRegion="polite">{report.data.isSent ? blockTexts.reported : blockTexts.reportedShown}</AppText>
            {report.data.email && <EmailCard email={report.data.email} />}
            <View className="flex-row flex-wrap gap-2.5">
              <Button title="Close" onPress={onClose} />
              <Button title={`Block ${name}`} look="outline" onPress={() => ask("block")} />
            </View>
          </>
        ) : (
          <Question text={blockTexts.report(name)} yes="Report the message" isPending={report.isPending} onYes={() => report.mutate()} onNo={goBack} />
        ))}
      {asked === null && (
        <>
          <View className="flex-row flex-wrap gap-1.5">
            {reactionEmojis.map((emoji) => {
              const isOn = reactions.some((one) => one.emoji === emoji && one.people.includes(myId));
              return (
                <Pressable
                  key={emoji}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isOn, disabled: react.isPending }}
                  accessibilityLabel={`React with ${emoji}`}
                  disabled={react.isPending}
                  onPress={() => react.mutate({ emoji, isOn: !isOn })}
                  className={`size-11 items-center justify-center rounded-full border-2 bg-background active:opacity-70 ${isOn ? "border-text" : "border-background"}`}
                >
                  <AppText allowFontScaling={false} className="text-xl">
                    {emoji}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <View className="flex-row flex-wrap gap-2.5">
            <Button title="Answer" onPress={onAnswer} />
            {onEdit && <Button title="Change" look="outline" onPress={onEdit} />}
            {!isMine && author && (
              <>
                <Button title="Report" look="outline" onPress={() => ask("report")} />
                <Button title={`Block ${name}`} look="outline" onPress={() => ask("block")} />
              </>
            )}
            {canDelete && <Button title="Delete" look="quiet-danger" onPress={() => ask("delete")} />}
          </View>
        </>
      )}
    </View>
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
      <AppText>{text}</AppText>
      <View className="flex-row flex-wrap gap-2.5">
        <Button title={isPending ? "One moment" : yes} {...(look && { look })} disabled={isPending} onPress={onYes} />
        <Button title="Go back" look="outline" disabled={isPending} onPress={onNo} />
      </View>
    </>
  );
}

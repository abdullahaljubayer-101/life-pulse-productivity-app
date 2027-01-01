import {
  chatTexts, mayAnswerMessage, partsWithLinks, reactionEmojis, shortMessage, type ChatLine, type ChatRoom, type Group, type Message, type NameOf, type ReactionEmoji, type WaitingMessage,
} from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { Ellipsis } from "lucide-react-native";
import { useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { Icon } from "../../components/icon.tsx";
import { PersonMark } from "../../components/person-mark.tsx";
import { usePlanState, useTick } from "../plans/use-plans.ts";
import { useProfile } from "../session/use-session.ts";
import { ChatPhoto } from "./chat-photo.tsx";

interface MessageRowProps {
  line: Extract<ChatLine, { kind: "message" }>;
  group: Group;
  room: ChatRoom;
  nameOf: NameOf;
  /** What somebody can do with it is shown below it. */
  isOpen: boolean;
  onOpen: (isOpen: boolean) => void;
  onAnswer: () => void;
  onEdit: (() => void) | undefined;
  canDelete: boolean;
}

const bubble = "shrink rounded-3xl px-4 py-2.5";

export function MessageRow({ line, group, room, nameOf, isOpen, onOpen, onAnswer, onEdit, canDelete }: MessageRowProps) {
  const { message, isMine, isFirst, isLast, time, seenBy } = line;
  const { author, text, photo, todo, kind, replyTo, reactions, editedAt, isDeleted } = message;
  const name = nameOf(author);
  const canDoSomething = mayAnswerMessage(message);
  const color = isMine ? "inverse" : "text";
  const open = () => canDoSomething && onOpen(!isOpen);
  const note = [isLast && time, editedAt && "changed", seenBy].filter(Boolean).join(", ");
  return (
    <View className={`${isFirst ? "pt-3" : "pt-1"} ${isMine ? "items-end" : "items-start"}`}>
      {!isMine && isFirst && (
        <AppText color="quiet" className="pb-1 pl-12 text-sm">
          {name}
          {author?.kind === "sample" && ", sample"}
          {author?.kind === "guest" && ", guest"}
        </AppText>
      )}
      <View className={`max-w-full items-end gap-2 ${isMine ? "flex-row-reverse pl-6" : "flex-row"}`}>
        {!isMine && (isLast ? <PersonMark person={author} members={group.members} /> : <View className="w-8 shrink-0" />)}
        {isDeleted ? (
          <View className={`${bubble} border border-line`}>
            <AppText color="quiet">{chatTexts.deleted}</AppText>
          </View>
        ) : kind === "todo" ? (
          <TodoCard todo={todo} text={text} nameOf={nameOf} />
        ) : (
          <Pressable onLongPress={open} className={`${bubble} gap-2 ${photo ? "p-1.5" : ""} ${isMine ? "bg-text" : "bg-quiet-surface"}`}>
            {replyTo && <Quote replyTo={replyTo} nameOf={nameOf} color={color} />}
            {photo && <ChatPhoto groupId={message.groupId} photo={photo} name={name} />}
            {text !== "" && (
              <AppText color={color} accessibilityLabel={`${name}: ${text}`} className={`text-base ${photo ? "px-2.5 pb-1" : ""}`}>
                <TextWithLinks text={text} color={color} />
              </AppText>
            )}
          </Pressable>
        )}
        {canDoSomething && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`More for the message of ${isMine ? "you" : name}: ${shortMessage({ ...message, hasPhoto: photo !== null }).slice(0, 40)}`}
            accessibilityState={{ expanded: isOpen }}
            onPress={open}
            className="-mx-1 size-11 shrink-0 items-center justify-center rounded-full active:bg-quiet-surface"
          >
            <Icon icon={Ellipsis} size={20} color="quietText" />
          </Pressable>
        )}
      </View>
      {reactions.length > 0 && <Reactions message={message} nameOf={nameOf} room={room} className={isMine ? "justify-end pr-10" : "pl-10"} />}
      {note !== "" && !isDeleted && (
        <AppText color="quiet" className={`pt-1 text-xs ${isMine ? "pr-10" : "pl-12"}`}>
          {note}
        </AppText>
      )}
      {isOpen && canDoSomething && (
        <Actions message={message} isMine={isMine} name={name} room={room} onClose={() => onOpen(false)} onAnswer={onAnswer} onEdit={onEdit} canDelete={canDelete} />
      )}
    </View>
  );
}

const TextWithLinks = ({ text, color }: { text: string; color: "inverse" | "text" }) =>
  partsWithLinks(text).map((part, place) =>
    part.isLink ? (
      <AppText key={place} accessibilityRole="link" color={color} className="text-base underline" onPress={() => void Linking.openURL(part.text).catch(() => undefined)}>
        {part.text}
      </AppText>
    ) : (
      part.text
    ),
  );

/** The start of the message that this one answers. */
function Quote({ replyTo, nameOf, color }: { replyTo: NonNullable<Message["replyTo"]>; nameOf: NameOf; color: "inverse" | "text" }) {
  return (
    <View className={`border-l-4 pl-2.5 opacity-80 ${color === "inverse" ? "border-background" : "border-text"}`}>
      <AppText weight="semibold" color={color} className="text-sm">
        {replyTo.isDeleted ? "Answer to" : nameOf(replyTo.author)}
      </AppText>
      <AppText numberOfLines={2} color={color} className="text-sm">
        {shortMessage(replyTo)}
      </AppText>
    </View>
  );
}

/** Shows how the to-do is now, not how it was when somebody sent it. The phone knows it better than the last answer of the chat. */
function TodoCard({ todo, text, nameOf }: { todo: Message["todo"]; text: string; nameOf: NameOf }) {
  const router = useRouter();
  const tick = useTick(todo?.id ?? "");
  const own = usePlanState().data?.todos.get(todo?.id ?? "");
  if (!todo) {
    return (
      <View className={`${bubble} border border-line`}>
        <AppText color="quiet">{chatTexts.goneTodo}</AppText>
      </View>
    );
  }
  const title = own?.title ?? todo.title;
  const isDone = own ? own.completedAt !== null : todo.isDone;
  const assignee = own ? own.assigneeId && nameOf({ id: own.assigneeId, name: todo.assignee?.name ?? "Somebody" }) : todo.assignee && nameOf(todo.assignee);
  return (
    <View className="w-72 max-w-full shrink gap-3 rounded-3xl bg-todos p-4">
      <View>
        <AppText color="block" className="text-sm">
          {isDone ? "Done" : assignee ? `To-do for ${assignee === "You" ? "you" : assignee}` : "To-do"}
        </AppText>
        <AppText weight="semibold" color="block" className={`text-lg ${isDone ? "line-through" : ""}`}>
          {title}
        </AppText>
        {text !== "" && <AppText color="block">{text}</AppText>}
      </View>
      {own && (
        <View className="flex-row flex-wrap gap-2">
          <Button title="Open" look="block-primary" role="link" onPress={() => router.push(`/todos/${todo.id}`)} />
          <Button title={isDone ? "Not done" : "Mark done"} look="block-outline" onPress={() => tick.todo(!isDone)} />
        </View>
      )}
    </View>
  );
}

function Reactions({ message: { id, reactions }, nameOf, room, className }: { message: Message; nameOf: NameOf; room: ChatRoom; className: string }) {
  const { id: myId } = useProfile();
  return (
    <View className={`flex-row flex-wrap gap-x-1.5 ${className}`}>
      {reactions.map(({ emoji, people }) => {
        const isOn = people.includes(myId);
        return (
          // Small to look at, and big enough for a thumb.
          <Pressable
            key={emoji}
            accessibilityRole="button"
            accessibilityState={{ selected: isOn }}
            accessibilityLabel={`${emoji} ${people.map((person) => nameOf({ id: person, name: "Somebody" })).join(", ")}`}
            onPress={() => void room.react(id, emoji, !isOn).catch(() => undefined)}
            className="min-h-11 justify-center active:opacity-70"
          >
            <View className={`h-8 flex-row items-center rounded-full border-2 bg-background px-2.5 ${isOn ? "border-text" : "border-line"}`}>
              <AppText maxFontSizeMultiplier={1.3} weight={isOn ? "semibold" : "regular"} className="text-sm">
                {emoji} {people.length}
              </AppText>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

interface ActionsProps extends Pick<MessageRowProps, "room" | "onAnswer" | "onEdit" | "canDelete"> {
  message: Message;
  isMine: boolean;
  name: string;
  onClose: () => void;
}

function Actions({ message: { id, reactions }, isMine, name, room, onClose, onAnswer, onEdit, canDelete }: ActionsProps) {
  const { id: myId } = useProfile();
  const [isAsking, setIsAsking] = useState(false);
  const react = useMutation({ mutationFn: ({ emoji, isOn }: { emoji: ReactionEmoji; isOn: boolean }) => room.react(id, emoji, isOn), onSuccess: onClose });
  const remove = useMutation({ mutationFn: () => room.remove(id), onSuccess: onClose });
  const error = react.error ?? remove.error;
  return (
    <View testID="message-actions" className="my-2 max-w-full gap-3 rounded-block bg-quiet-surface p-4">
      {error && <ErrorText>{error.message}</ErrorText>}
      {isAsking ? (
        <>
          <AppText>{isMine ? chatTexts.deleteOwn : chatTexts.deleteOther(name)}</AppText>
          <View className="flex-row flex-wrap gap-2.5">
            <Button title={remove.isPending ? "One moment" : "Delete the message"} look="danger" disabled={remove.isPending} onPress={() => remove.mutate()} />
            <Button title="Go back" look="outline" disabled={remove.isPending} onPress={() => setIsAsking(false)} />
          </View>
        </>
      ) : (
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
            {canDelete && <Button title="Delete" look="quiet-danger" onPress={() => setIsAsking(true)} />}
          </View>
        </>
      )}
    </View>
  );
}

/** A message that the API does not have yet. */
export function WaitingRow({ message: { id, text, replyTo, todoId, problem }, nameOf, isOffline, room }: { message: WaitingMessage; nameOf: NameOf; isOffline: boolean; room: ChatRoom }) {
  return (
    <View className="items-end gap-1 pl-6 pr-10 pt-1">
      <View className={`${bubble} gap-2 bg-text opacity-70`}>
        {replyTo && <Quote replyTo={replyTo} nameOf={nameOf} color="inverse" />}
        <AppText color="inverse">{text || (todoId ? "A to-do" : "")}</AppText>
      </View>
      {problem === null ? (
        <AppText color="quiet" className="text-xs">
          {isOffline ? chatTexts.waiting : chatTexts.sending}
        </AppText>
      ) : (
        <View className="items-end gap-2">
          <ErrorText>{problem}</ErrorText>
          <View className="flex-row flex-wrap justify-end gap-2">
            <Button title="Try again" look="quiet" onPress={() => room.tryAgain(id)} />
            <Button title="Remove" look="quiet" onPress={() => room.forget(id)} />
          </View>
        </View>
      )}
    </View>
  );
}

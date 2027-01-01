import {
  chatTexts, mayAnswerMessage, partsWithLinks, reactionEmojis, shortMessage, type ChatLine, type ChatRoom, type Group, type Message, type NameOf, type WaitingMessage,
} from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { Ellipsis } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { PersonMark } from "../../components/person-mark.tsx";
import { useHere } from "../plans/use-back.ts";
import { useTick } from "../plans/use-plans.ts";
import { useProfile } from "../session/use-session.ts";
import { ChatPhoto } from "./chat-photo.tsx";

interface MessageLineProps {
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

const bubble = "max-w-full min-w-0 rounded-3xl px-4 py-2.5 wrap-anywhere";
const colors = { mine: "bg-text text-background", other: "bg-quiet-surface text-text" };

export function MessageLine({ line, group, room, nameOf, isOpen, onOpen, onAnswer, onEdit, canDelete }: MessageLineProps) {
  const { message, isMine, isFirst, isLast, time, seenBy } = line;
  const { id, author, text, photo, todo, kind, replyTo, reactions, editedAt, isDeleted } = message;
  const name = nameOf(author);
  const canDoSomething = mayAnswerMessage(message);
  return (
    <li id={id} className={`flex flex-col ${isFirst ? "pt-3" : "pt-1"} ${isMine ? "items-end" : "items-start"}`}>
      {!isMine && isFirst && (
        <span className="pb-1 pl-12 text-sm text-quiet-text">
          {name}
          {author?.kind === "sample" && ", sample"}
          {author?.kind === "guest" && ", guest"}
        </span>
      )}
      <div className={`flex max-w-[min(100%,36rem)] items-end gap-2 ${isMine ? "flex-row-reverse pl-6" : ""}`}>
        {!isMine && (isLast ? <PersonMark person={author} members={group.members} /> : <span className="w-8 shrink-0" />)}
        {isDeleted ? (
          <p className={`${bubble} border border-line text-quiet-text italic`}>{chatTexts.deleted}</p>
        ) : kind === "todo" ? (
          <TodoCard todo={todo} text={text} nameOf={nameOf} room={room} />
        ) : (
          <div className={`${bubble} flex flex-col gap-2 ${photo ? "p-1.5!" : ""} ${isMine ? colors.mine : colors.other}`}>
            {/* A screen reader goes line by line, and there the place on the right says nothing. */}
            <span className="sr-only">{isMine ? "You:" : `${name}:`}</span>
            {replyTo && <Quote replyTo={replyTo} nameOf={nameOf} />}
            {photo && <ChatPhoto groupId={message.groupId} photo={photo} name={name} />}
            {text && (
              <p className={`whitespace-pre-wrap ${photo ? "px-2.5 pb-1" : ""}`}>
                <TextWithLinks text={text} />
              </p>
            )}
          </div>
        )}
        {canDoSomething && (
          <button
            type="button"
            aria-label={`More for the message of ${isMine ? "you" : name}: ${shortMessage({ ...message, hasPhoto: photo !== null }).slice(0, 40)}`}
            aria-expanded={isOpen}
            onClick={() => onOpen(!isOpen)}
            className="-mx-1 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-quiet-text hover:bg-quiet-surface"
          >
            <Ellipsis aria-hidden size={20} />
          </button>
        )}
      </div>
      {reactions.length > 0 && <Reactions message={message} nameOf={nameOf} room={room} className={isMine ? "justify-end pr-10" : "pl-10"} />}
      {(isLast || editedAt || seenBy) && !isDeleted && (
        <span className={`pt-1 text-xs text-quiet-text ${isMine ? "pr-10" : "pl-12"}`}>{[isLast && time, editedAt && "changed", seenBy].filter(Boolean).join(", ")}</span>
      )}
      {isOpen && canDoSomething && (
        <Actions message={message} isMine={isMine} name={name} room={room} onClose={() => onOpen(false)} onAnswer={onAnswer} onEdit={onEdit} canDelete={canDelete} />
      )}
    </li>
  );
}

const TextWithLinks = ({ text }: { text: string }) =>
  partsWithLinks(text).map((part, place) =>
    part.isLink ? (
      <a key={place} href={part.text} target="_blank" rel="noopener noreferrer nofollow" className="underline">
        {part.text}
      </a>
    ) : (
      part.text
    ),
  );

/** The start of the message that this one answers. It leads there when that one is on the page. */
function Quote({ replyTo, nameOf }: { replyTo: NonNullable<Message["replyTo"]>; nameOf: NameOf }) {
  return (
    <button
      type="button"
      onClick={() => document.getElementById(replyTo.id)?.scrollIntoView({ block: "center" })}
      className="flex min-h-11 min-w-0 cursor-pointer flex-col justify-center border-l-3 border-current pl-2.5 text-left text-sm opacity-80"
    >
      <span className="font-semibold">{replyTo.isDeleted ? "Answer to" : nameOf(replyTo.author)}</span>
      <span className="line-clamp-2">{shortMessage(replyTo)}</span>
    </button>
  );
}

/** Shows how the to-do is now, not how it was when somebody sent it. */
function TodoCard({ todo, text, nameOf, room }: { todo: Message["todo"]; text: string; nameOf: NameOf; room: ChatRoom }) {
  const here = useHere();
  const tick = useTick(todo?.id ?? "");
  if (!todo) return <p className={`${bubble} border border-line text-quiet-text italic`}>{chatTexts.goneTodo}</p>;
  const { id, title, isDone, assignee } = todo;
  return (
    <div className="flex w-72 max-w-full min-w-0 flex-col gap-3 rounded-3xl bg-todos p-4 wrap-anywhere text-on-block">
      <div>
        <p className="text-sm">{isDone ? "Done" : assignee ? `To-do for ${nameOf(assignee) === "You" ? "you" : nameOf(assignee)}` : "To-do"}</p>
        <p className={`text-lg/6 font-semibold ${isDone ? "line-through" : ""}`}>{title}</p>
        {text && <p className="pt-1 whitespace-pre-wrap">{text}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Link to={`/todos/${id}`} state={here} className="flex min-h-11 items-center rounded-full bg-on-block px-5 font-semibold text-white">
          Open
        </Link>
        <Button
          look="block-outline"
          className="px-5"
          onClick={() => {
            tick.todo(!isDone);
            void room.catchUp().catch(() => undefined);
          }}
        >
          {isDone ? "Not done" : "Mark done"}
        </Button>
      </div>
    </div>
  );
}

function Reactions({ message: { id, reactions }, nameOf, room, className }: { message: Message; nameOf: NameOf; room: ChatRoom; className: string }) {
  const { id: myId } = useProfile();
  const members = (people: string[]) => people.map((person) => nameOf({ id: person, name: "Somebody" })).join(", ");
  return (
    <ul aria-label="Reactions" className={`flex flex-wrap gap-x-1.5 ${className}`}>
      {reactions.map(({ emoji, people }) => {
        const isOn = people.includes(myId);
        return (
          <li key={emoji}>
            <button
              type="button"
              aria-pressed={isOn}
              title={members(people)}
              aria-label={`${emoji} ${members(people)}`}
              onClick={() => void room.react(id, emoji, !isOn).catch(() => undefined)}
              className="flex min-h-11 cursor-pointer items-center"
            >
              {/* Small to look at, and big enough for a thumb. */}
              <span className={`flex h-8 items-center gap-1 rounded-full border-2 bg-background px-2.5 text-sm ${isOn ? "border-text font-semibold" : "border-line"}`}>
                {emoji} {people.length}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

interface ActionsProps extends Pick<MessageLineProps, "room" | "onAnswer" | "onEdit" | "canDelete"> {
  message: Message;
  isMine: boolean;
  name: string;
  onClose: () => void;
}

function Actions({ message: { id, reactions }, isMine, name, room, onClose, onAnswer, onEdit, canDelete }: ActionsProps) {
  const { id: myId } = useProfile();
  const [isAsking, setIsAsking] = useState(false);
  const react = useMutation({
    mutationFn: ({ emoji, isOn }: { emoji: (typeof reactionEmojis)[number]; isOn: boolean }) => room.react(id, emoji, isOn),
    onSuccess: onClose,
  });
  const remove = useMutation({ mutationFn: () => room.remove(id), onSuccess: onClose });
  const error = react.error ?? remove.error;
  return (
    <div role="group" aria-label="What to do with the message" className="my-2 flex max-w-full flex-col gap-3 rounded-block bg-quiet-surface p-4">
      {error && <ErrorText>{error.message}</ErrorText>}
      {isAsking ? (
        <>
          <p>{isMine ? chatTexts.deleteOwn : chatTexts.deleteOther(name)}</p>
          <div className="flex flex-wrap gap-2.5">
            <Button autoFocus look="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>
              {remove.isPending ? "One moment" : "Delete the message"}
            </Button>
            <Button look="outline" disabled={remove.isPending} onClick={() => setIsAsking(false)}>
              Go back
            </Button>
          </div>
        </>
      ) : (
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
            {canDelete && (
              <Button look="outline" className="border-error! text-error!" onClick={() => setIsAsking(true)}>
                Delete
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** A message that the API does not have yet. */
export function WaitingLine({ message: { id, text, replyTo, todoId, problem }, nameOf, isOffline, room }: { message: WaitingMessage; nameOf: NameOf; isOffline: boolean; room: ChatRoom }) {
  return (
    <li className="flex flex-col items-end gap-1 pt-1 pr-10">
      <div className={`${bubble} flex max-w-[min(100%,34rem)] flex-col gap-2 opacity-70 ${colors.mine}`}>
        <span className="sr-only">You:</span>
        {replyTo && <Quote replyTo={replyTo} nameOf={nameOf} />}
        <p className="whitespace-pre-wrap">{text || (todoId ? "A to-do" : "")}</p>
      </div>
      {problem === null ? (
        <span className="text-xs text-quiet-text">{isOffline ? chatTexts.waiting : chatTexts.sending}</span>
      ) : (
        <div className="flex flex-col items-end gap-2">
          <ErrorText>{problem}</ErrorText>
          <div className="flex flex-wrap justify-end gap-2">
            <Button look="quiet" onClick={() => room.tryAgain(id)}>
              Try again
            </Button>
            <Button look="quiet" onClick={() => room.forget(id)}>
              Remove
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

import {
  blockTexts, chatLines, chatTexts, mayDeleteMessage, mayEditMessage, namesIn, noticeText, presenceText, roomNotes, typingText, type ChatRoom, type GroupPage, type Message,
} from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowLeft, CloudOff, Users } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { Button, ButtonLink } from "../../components/button.tsx";
import { Loading } from "../../components/loading.tsx";
import { StateMessage } from "../../components/state-message.tsx";
import { groupQuery } from "../plans/plans.ts";
import { useHere } from "../plans/use-back.ts";
import { useIsGuest, useProfile } from "../session/use-session.ts";
import { Composer, type Writing } from "./composer.tsx";
import { MessageLine, WaitingLine } from "./message-line.tsx";
import { useChat } from "./use-chat.ts";

export function ChatPage() {
  const { id = "" } = useParams();
  return <Answer question={useQuery(groupQuery(id))}>{(page) => <Chat key={id} page={page} />}</Answer>;
}

function Chat({ page: { group } }: { page: GroupPage }) {
  const { id, name, members } = group;
  usePageTitle(name);
  const { id: myId, timeZone } = useProfile();
  const isGuest = useIsGuest();
  const { room, state, markRead, tryAgain } = useChat(group);
  const [writing, setWriting] = useState<Writing>({ kind: "new" });
  const [openId, setOpenId] = useState<string | null>(null);
  /** Whom somebody has blocked a moment ago. */
  const [justBlocked, setJustBlocked] = useState<string | null>(null);
  const here = useHere();
  const nameOf = namesIn(members, myId);
  const now = new Date();
  const typing = typingText(state.typing, members);

  if (state.isOver) {
    return (
      <StateMessage icon={Users} title="This chat is over for you" text={chatTexts.over} isNews>
        {!isGuest && <ButtonLink to="/groups">Go to my groups</ButtonLink>}
      </StateMessage>
    );
  }
  const lines = chatLines(state, { myId, members, timeZone, now });
  /** Then nobody knows who is there. */
  const isOffline = state.problem?.code === "no_connection";
  const startWriting = (next: Writing) => {
    setWriting(next);
    setOpenId(null);
    setJustBlocked(null);
  };
  return (
    <section aria-label={`Chat of ${name}`} className="-mx-4 flex min-h-0 grow flex-col first:-mt-4 md:mx-0 md:first:mt-0">
      <header className="flex items-center gap-1 rounded-b-block bg-groups p-3 pl-2 text-on-block md:rounded-block">
        {!isGuest && (
          <Link to="/groups" aria-label="Groups" className="flex size-11 shrink-0 items-center justify-center rounded-full">
            <ArrowLeft aria-hidden size={22} />
          </Link>
        )}
        <Link to={`/groups/${id}`} state={here} className="flex min-h-11 min-w-0 grow items-center justify-between gap-3 rounded-full pr-3 first:pl-3">
          <span className="flex min-w-0 flex-col">
            <h1 className="truncate text-lg/6 font-semibold">{name}</h1>
            <span className="text-sm">{presenceText(group, isOffline ? [] : state.online)}</span>
          </span>
          <Users aria-label="People and projects" size={22} className="shrink-0" />
        </Link>
      </header>
      <Messages room={room} newestId={lines.at(-1)?.key} isOwnNews={isOwn(lines.at(-1), myId)} hasOlder={state.hasOlder} isLoadingOlder={state.isLoadingOlder} onBottom={markRead}>
        {group.isSample && <p className="pb-2 text-center text-sm text-quiet-text">{chatTexts.sampleReplies}</p>}
        {!state.isLoaded && (state.problem ? <NotLoaded text={state.problem.message} onTryAgain={tryAgain} /> : <Loading text="Loading the messages" />)}
        {state.isLoaded && lines.length === 0 && <p className="py-6 text-center text-quiet-text">{chatTexts.empty}</p>}
        {state.isTrimmed && !state.hasOlder && <p className="py-2 text-center text-sm text-quiet-text">{chatTexts.trimmed}</p>}
        <ol aria-label="Messages" className="flex flex-col">
          {lines.map((line) => {
            switch (line.kind) {
              case "day":
                return (
                  <li key={line.key} className="pt-5 pb-1 text-center text-sm font-medium text-quiet-text">
                    {line.text}
                  </li>
                );
              case "notice":
                return (
                  <li key={line.key} className="px-4 py-1.5 text-center text-sm wrap-anywhere text-quiet-text">
                    {noticeText(line.message, nameOf)}
                  </li>
                );
              case "waiting":
                return <WaitingLine key={line.key} message={line.message} nameOf={nameOf} isOffline={isOffline} room={room} />;
              case "message":
                return (
                  <MessageLine
                    key={line.key}
                    line={line}
                    group={group}
                    room={room}
                    nameOf={nameOf}
                    isOpen={openId === line.key}
                    onOpen={(isOpen) => setOpenId(isOpen ? line.key : null)}
                    onAnswer={() => startWriting({ kind: "answer", message: line.message })}
                    onEdit={mayEditMessage(line.message, myId, now) ? () => startWriting({ kind: "edit", message: line.message }) : undefined}
                    onBlock={setJustBlocked}
                    canDelete={mayDeleteMessage(line.message, { personId: myId, isGroupOwner: group.isOwner })}
                  />
                );
            }
          })}
        </ol>
        <p role="status" className="min-h-6 pt-1 pl-12 text-sm text-quiet-text">
          {typing}
        </p>
      </Messages>
      <div className="flex flex-col gap-2 border-t border-line px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-0 md:pb-0">
        {state.isLoaded && state.problem && (
          <p role="status" className="flex items-center gap-2 text-sm text-quiet-text">
            <CloudOff aria-hidden size={18} className="shrink-0" />
            {isOffline ? chatTexts.noInternet : state.problem.message}
          </p>
        )}
        {justBlocked !== null && <p role="status">{blockTexts.done(justBlocked)}</p>}
        {[...(state.hasLive ? [] : [chatTexts.slow]), ...roomNotes(state.room)].map((note) => (
          <p key={note} className="text-sm text-quiet-text">
            {note}
          </p>
        ))}
        <Composer key={writing.kind === "new" ? "new" : `${writing.kind} ${writing.message.id}`} room={room} groupId={id} writing={writing} nameOf={nameOf} onEnd={() => setWriting({ kind: "new" })} />
      </div>
    </section>
  );
}

const isOwn = (line: ReturnType<typeof chatLines>[number] | undefined, myId: string) => line?.kind === "waiting" || (line?.kind === "message" && (line.message satisfies Message).author?.id === myId);

function NotLoaded({ text, onTryAgain }: { text: string; onTryAgain: () => void }) {
  return (
    <StateMessage icon={CloudOff} title="The messages could not be loaded" text={text} isNews>
      <Button onClick={onTryAgain}>Try again</Button>
    </StateMessage>
  );
}

interface MessagesProps {
  room: ChatRoom;
  newestId: string | undefined;
  isOwnNews: boolean;
  hasOlder: boolean;
  isLoadingOlder: boolean;
  onBottom: () => void;
  children: React.ReactNode;
}

const nearly = 60;

/**
 * Scrolls by itself, and starts at the bottom. In a column that runs from the bottom to the top, browsers measure from
 * the bottom. So older messages that come above move nothing.
 */
function Messages({ room, newestId, isOwnNews, hasOlder, isLoadingOlder, onBottom, children }: MessagesProps) {
  const box = useRef<HTMLDivElement>(null);
  const before = useRef({ newestId, height: 0 });
  /** Where the newest message was when somebody began to read above. */
  const [leftAt, setLeftAt] = useState<{ id: string | undefined } | null>(null);
  const isAtBottom = () => Math.abs(box.current?.scrollTop ?? 0) < nearly;
  const goToBottom = () => {
    if (box.current) box.current.scrollTop = 0;
  };

  useLayoutEffect(() => {
    const element = box.current!;
    const { newestId: lastId, height } = before.current;
    before.current = { newestId, height: element.scrollHeight };
    if (newestId === lastId || lastId === undefined) return;
    if (isOwnNews) goToBottom();
    // Somebody reads something from before, so the page must not move under their eyes.
    else if (!isAtBottom()) element.scrollTop -= element.scrollHeight - height;
  });
  useEffect(() => {
    if (isAtBottom()) onBottom();
    // Only for a new message. What to do with it is always the newest function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newestId]);

  return (
    <div className="relative flex min-h-0 grow flex-col">
      <div
        ref={box}
        // A keyboard can scroll it too.
        tabIndex={0}
        role="region"
        aria-label="Messages and what has happened"
        className="flex min-h-0 grow flex-col-reverse overflow-y-auto overscroll-contain px-3 [overflow-anchor:none] md:px-1"
        onScroll={() => {
          const element = box.current!;
          if (isAtBottom()) {
            setLeftAt(null);
            onBottom();
          } else setLeftAt((before) => before ?? { id: newestId });
          if (hasOlder && !isLoadingOlder && element.scrollHeight - element.clientHeight - Math.abs(element.scrollTop) < 300) void room.loadOlder();
        }}
      >
        <div className="pt-3">
          {hasOlder && (
            <div className="flex justify-center pb-2">
              <Button look="quiet" disabled={isLoadingOlder} onClick={() => void room.loadOlder()}>
                {isLoadingOlder ? "One moment" : "Show older messages"}
              </Button>
            </div>
          )}
          {children}
        </div>
      </div>
      {leftAt && leftAt.id !== newestId && (
        <Button className="absolute bottom-3 left-1/2 -translate-x-1/2 shadow-lg" onClick={goToBottom}>
          <ArrowDown aria-hidden size={18} />
          New messages
        </Button>
      )}
    </div>
  );
}

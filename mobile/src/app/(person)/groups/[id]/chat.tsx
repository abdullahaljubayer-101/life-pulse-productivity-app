import {
  blockTexts, chatLines, chatTexts, groupAnswer, mayDeleteMessage, mayEditMessage, namesIn, noticeText, presenceText, roomNotes, typingText, type ChatLine, type Group,
} from "@life-pulse/shared";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { ArrowDown, ChevronLeft, CloudOff, Users } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Answer } from "../../../../components/answer.tsx";
import { AppText } from "../../../../components/app-text.tsx";
import { Button } from "../../../../components/button.tsx";
import { useDarkClock } from "../../../../components/dark-clock.ts";
import { Icon } from "../../../../components/icon.tsx";
import { Loading } from "../../../../components/loading.tsx";
import { PageHeader } from "../../../../components/page-header.tsx";
import { Page } from "../../../../components/page.tsx";
import { StateMessage } from "../../../../components/state-message.tsx";
import { useKeyboardIsOpen } from "../../../../components/use-keyboard.ts";
import { Composer, type Writing } from "../../../../features/chat/composer.tsx";
import { MessageRow, WaitingRow } from "../../../../features/chat/message-row.tsx";
import { useChat } from "../../../../features/chat/use-chat.ts";
import { usePlan } from "../../../../features/plans/use-plans.ts";
import { useProfile } from "../../../../features/session/use-session.ts";

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const question = usePlan("group", groupAnswer, id);
  if (question.data) return <Chat key={id} group={question.data.group} />;
  return (
    <Page header={<PageHeader title="Chat" color="groups" withBack backTo="/groups" />}>
      <Answer question={question}>{() => null}</Answer>
    </Page>
  );
}

const nearly = 60;

function Chat({ group }: { group: Group }) {
  const { members } = group;
  const { id: myId, timeZone } = useProfile();
  const { bottom } = useSafeAreaInsets();
  const isKeyboardOpen = useKeyboardIsOpen();
  const { room, state, setBlocked } = useChat(group);
  const [writing, setWriting] = useState<Writing>({ kind: "new" });
  const [openId, setOpenId] = useState<string | null>(null);
  /** Whom somebody has blocked a moment ago. */
  const [justBlocked, setJustBlocked] = useState<string | null>(null);
  /** Where the newest message was when somebody began to read above. */
  const [leftAt, setLeftAt] = useState<{ id: string | undefined } | null>(null);
  const list = useRef<FlatList<ChatLine>>(null);
  const isFocused = useIsFocused();
  const nameOf = namesIn(members, myId);
  const now = new Date();
  const lines = chatLines(state, { myId, members, timeZone, now });
  const newest = lines.at(-1);
  const isAtBottom = leftAt === null;
  const newestNumber = state.messages.at(-1)?.number ?? 0;

  useEffect(() => {
    if (isFocused && isAtBottom && newestNumber > 0) void room.read();
  }, [room, isFocused, isAtBottom, newestNumber]);
  // Somebody who sends something wants to see it.
  const waitingId = newest?.kind === "waiting" ? newest.key : null;
  useEffect(() => {
    if (waitingId) list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [waitingId]);

  if (state.isOver) {
    return (
      <Page header={<PageHeader title={group.name} color="groups" withBack backTo="/groups" />}>
        <StateMessage icon={Users} title="This chat is over for you" text={chatTexts.over} />
      </Page>
    );
  }
  const startWriting = (next: Writing) => {
    setWriting(next);
    setOpenId(null);
    setJustBlocked(null);
  };
  const isOffline = state.problem?.code === "no_connection";
  const notes = [...(state.hasLive ? [] : [chatTexts.slow]), ...roomNotes(state.room)];

  const row = ({ item: line }: { item: ChatLine }) => {
    switch (line.kind) {
      case "day":
        return (
          <AppText weight="medium" color="quiet" className="pb-1 pt-5 text-center text-sm">
            {line.text}
          </AppText>
        );
      case "notice":
        return (
          <AppText color="quiet" className="px-4 py-1.5 text-center text-sm">
            {noticeText(line.message, nameOf)}
          </AppText>
        );
      case "waiting":
        return <WaitingRow message={line.message} nameOf={nameOf} isOffline={isOffline} room={room} />;
      case "message":
        return (
          <MessageRow
            line={line}
            group={group}
            room={room}
            nameOf={nameOf}
            isOpen={openId === line.key}
            onOpen={(isOpen) => setOpenId(isOpen ? line.key : null)}
            onAnswer={() => startWriting({ kind: "answer", message: line.message })}
            onEdit={mayEditMessage(line.message, myId, now) ? () => startWriting({ kind: "edit", message: line.message }) : undefined}
            onBlock={(person) => {
              setBlocked(person, true);
              setJustBlocked(person.name);
            }}
            canDelete={mayDeleteMessage(line.message, { personId: myId, isGroupOwner: group.isOwner })}
          />
        );
    }
  };

  return (
    <View className="flex-1 bg-background">
      {/* Without internet, nobody knows who is there. */}
      <ChatHeader group={group} online={isOffline ? [] : state.online} />
      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <View className="flex-1">
          {state.isLoaded || state.waiting.length > 0 ? (
            // It is upside down, so it starts with the newest one, and older ones that come above move nothing.
            <FlatList
              ref={list}
              inverted
              testID="messages"
              data={lines.toReversed()}
              keyExtractor={({ key }) => key}
              renderItem={row}
              extraData={openId}
              keyboardShouldPersistTaps="handled"
              maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: nearly }}
              scrollEventThrottle={100}
              onScroll={({ nativeEvent: { contentOffset } }) =>
                setLeftAt((before) => (contentOffset.y < nearly ? null : (before ?? { id: newest?.key })))
              }
              onEndReached={() => void room.loadOlder()}
              contentContainerClassName="px-3 pb-3 pt-1"
              ListHeaderComponent={
                <AppText accessibilityLiveRegion="polite" color="quiet" className="min-h-6 pl-12 text-sm">
                  {typingText(state.typing, members)}
                </AppText>
              }
              ListFooterComponent={
                <View className="items-center gap-2 pb-1">
                  {group.isSample && (
                    <AppText color="quiet" className="text-center text-sm">
                      {chatTexts.sampleReplies}
                    </AppText>
                  )}
                  {state.isTrimmed && !state.hasOlder && (
                    <AppText color="quiet" className="text-center text-sm">
                      {chatTexts.trimmed}
                    </AppText>
                  )}
                  {state.hasOlder && (
                    <Button title={state.isLoadingOlder ? "One moment" : "Show older messages"} look="quiet" disabled={state.isLoadingOlder} onPress={() => void room.loadOlder()} />
                  )}
                </View>
              }
            />
          ) : state.problem ? (
            <View className="p-4">
              <StateMessage icon={CloudOff} title="The messages could not be loaded" text={state.problem.message}>
                <Button title="Try again" onPress={() => void room.catchUp().catch(() => undefined)} />
              </StateMessage>
            </View>
          ) : (
            <View className="p-4">
              <Loading text="Loading the messages" />
            </View>
          )}
          {leftAt && leftAt.id !== newest?.key && (
            <View className="absolute bottom-3 w-full items-center">
              <Button title="New messages" icon={ArrowDown} onPress={() => list.current?.scrollToOffset({ offset: 0 })} />
            </View>
          )}
        </View>
        {/* In Expo Go on Android, the room for the bar of the system grows by the whole keyboard. */}
        <View testID="writing" className="gap-2 border-t border-line px-3 pt-3" style={{ paddingBottom: isKeyboardOpen ? 12 : Math.max(bottom, 12) }}>
          {state.isLoaded && state.problem && (
            <View className="flex-row items-center gap-2">
              <Icon icon={CloudOff} size={18} color="quietText" />
              <AppText maxFontSizeMultiplier={1.4} color="quiet" className="shrink text-sm">
                {isOffline ? chatTexts.noInternet : state.problem.message}
              </AppText>
            </View>
          )}
          {justBlocked !== null && <AppText accessibilityLiveRegion="polite">{blockTexts.done(justBlocked)}</AppText>}
          {notes.map((note) => (
            <AppText key={note} maxFontSizeMultiplier={1.4} color="quiet" className="text-sm">
              {note}
            </AppText>
          ))}
          <Composer
            key={writing.kind === "new" ? "new" : `${writing.kind} ${writing.message.id}`}
            room={room}
            groupId={group.id}
            writing={writing}
            nameOf={nameOf}
            onEnd={() => setWriting({ kind: "new" })}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Smaller than on other pages, so there is room for the messages. The name opens the people and the projects. */
function ChatHeader({ group, online }: { group: Group; online: string[] }) {
  const router = useRouter();
  const { top } = useSafeAreaInsets();
  useDarkClock(useIsFocused());
  const presence = presenceText(group, online);
  return (
    <View className="flex-row items-center rounded-b-block bg-groups pb-3 pl-2 pr-3" style={{ paddingTop: top + 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={() => (router.canGoBack() ? router.back() : router.replace("/groups"))}
        className="size-11 items-center justify-center active:opacity-70"
      >
        <Icon icon={ChevronLeft} size={28} color="onBlock" />
      </Pressable>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${group.name}, ${presence}. People and projects`}
        testID="open-group"
        onPress={() => router.push(`/groups/${group.id}`)}
        className="min-h-11 flex-1 flex-row items-center gap-3 pr-2 active:opacity-70"
      >
        <View className="flex-1">
          <AppText maxFontSizeMultiplier={1.4} numberOfLines={1} weight="semibold" color="block" className="text-lg">
            {group.name}
          </AppText>
          <AppText maxFontSizeMultiplier={1.4} numberOfLines={1} color="block" className="text-sm">
            {presence}
          </AppText>
        </View>
        <Icon icon={Users} size={22} color="onBlock" />
      </Pressable>
    </View>
  );
}

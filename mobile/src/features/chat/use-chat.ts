import { messageForSamples, samplesAnswerAfter, withoutBlocked, type Blocked, type ChatRoomState, type Group } from "@life-pulse/shared";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { useChats, useOpenPlans } from "../plans/use-plans.ts";
import { useProfile } from "../session/use-session.ts";

/** The chat of a group, live while its page is on the screen. Give each group a component of its own, with a `key`. */
export function useChat(group: Group) {
  const { chats } = useOpenPlans();
  const { id: myId } = useProfile();
  const [room] = useState(() => chats.room(group.id));
  const all = useSyncExternalStore(room.subscribe, room.getState);
  const { blocked } = useChats();
  const state = useMemo((): ChatRoomState => {
    if (blocked) return withoutBlocked(all, new Set(blocked.map(({ id }) => id)));
    // Nobody should see a message of a blocked person for a moment, so the page waits until the phone knows them.
    return { ...all, messages: [], isLoaded: false };
  }, [all, blocked]);
  useFocusEffect(
    useCallback(() => {
      // Behind another app, the phone stops everything at any moment, and nobody should believe that this person is there.
      const follow = (now: string) => (now === "active" ? room.open() : room.close());
      // At the start, a phone can say "unknown". Somebody has just opened this page, so it is on the screen.
      if (AppState.currentState !== "background") room.open();
      const subscription = AppState.addEventListener("change", follow);
      return () => {
        subscription.remove();
        room.close();
      };
    }, [room]),
  );
  const unanswered = messageForSamples(group, all, myId);
  useEffect(() => {
    if (!unanswered) return;
    const timer = setTimeout(() => void room.askSamples().catch(() => undefined), samplesAnswerAfter);
    return () => clearTimeout(timer);
  }, [room, unanswered]);
  return { room, state, setBlocked: (person: Blocked, isBlocked: boolean) => chats.setBlocked(person, isBlocked) };
}

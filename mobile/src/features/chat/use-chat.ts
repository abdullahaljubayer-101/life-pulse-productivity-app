import { withoutBlocked, type Blocked, type ChatRoomState } from "@life-pulse/shared";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { useChats, useOpenPlans } from "../plans/use-plans.ts";

/** The chat of a group, live while its page is on the screen. Give each group a component of its own, with a `key`. */
export function useChat(groupId: string) {
  const { chats } = useOpenPlans();
  const [room] = useState(() => chats.room(groupId));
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
  return { room, state, setBlocked: (person: Blocked, isBlocked: boolean) => chats.setBlocked(person, isBlocked) };
}

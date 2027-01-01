import { ApiError, messageForSamples, samplesAnswerAfter, withoutBlocked, type ChatRoomState, type Group } from "@life-pulse/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { chatsQuery } from "../plans/plans.ts";
import { useProfile } from "../session/use-session.ts";
import { roomOf } from "./rooms.ts";

/** The chat of a group, live while the page is on the screen. Give each group a component of its own, with a `key`. */
export function useChat(group: Group) {
  const { id: groupId } = group;
  const queryClient = useQueryClient();
  const { id: myId } = useProfile();
  const [room] = useState(() => roomOf(queryClient, myId, groupId));
  const all = useSyncExternalStore(room.subscribe, room.getState);
  const { data, error, refetch } = useQuery(chatsQuery);
  const blocked = data?.blocked;
  const state = useMemo((): ChatRoomState => {
    if (blocked) return withoutBlocked(all, new Set(blocked.map(({ id }) => id)));
    // Nobody should see a message of a blocked person for a moment, so the page waits until it knows them.
    return { ...all, messages: [], isLoaded: false, problem: error instanceof ApiError ? error : all.problem };
  }, [all, blocked, error]);

  useEffect(() => {
    // A tab behind another one hears nothing, so it uses up nothing, and nobody believes that this person is there.
    const follow = () => (document.visibilityState === "visible" ? room.open() : room.close());
    follow();
    const wake = () => room.wake();
    document.addEventListener("visibilitychange", follow);
    window.addEventListener("online", wake);
    return () => {
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", follow);
      room.close();
      // The numbers on the other pages.
      void queryClient.invalidateQueries(chatsQuery);
    };
  }, [room, queryClient]);

  const unanswered = messageForSamples(group, all, myId);
  useEffect(() => {
    if (!unanswered) return;
    const timer = setTimeout(() => void room.askSamples().catch(() => undefined), samplesAnswerAfter);
    return () => clearTimeout(timer);
  }, [room, unanswered]);

  /** The newest message is on the screen. */
  const markRead = () => {
    if (document.visibilityState !== "visible") return;
    void room.read();
    queryClient.setQueryData(chatsQuery.queryKey, (answer) => {
      if (!answer?.chats.some((chat) => chat.groupId === groupId && chat.unread > 0)) return answer;
      return { ...answer, chats: answer.chats.map((chat) => (chat.groupId === groupId ? { ...chat, unread: 0 } : chat)) };
    });
  };
  const tryAgain = () => {
    if (!blocked) void refetch();
    void room.catchUp().catch(() => undefined);
  };
  return { room, state, markRead, tryAgain };
}

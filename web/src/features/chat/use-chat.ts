import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";
import { chatsQuery } from "../plans/plans.ts";
import { useProfile } from "../session/use-session.ts";
import { roomOf } from "./rooms.ts";

/** The chat of a group, live while the page is on the screen. Give each group a component of its own, with a `key`. */
export function useChat(groupId: string) {
  const queryClient = useQueryClient();
  const { id: myId } = useProfile();
  const [room] = useState(() => roomOf(queryClient, myId, groupId));
  const state = useSyncExternalStore(room.subscribe, room.getState);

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

  /** The newest message is on the screen. */
  const markRead = () => {
    if (document.visibilityState !== "visible") return;
    void room.read();
    queryClient.setQueryData(chatsQuery.queryKey, (answer) => {
      if (!answer?.chats.some((chat) => chat.groupId === groupId && chat.unread > 0)) return answer;
      return { chats: answer.chats.map((chat) => (chat.groupId === groupId ? { ...chat, unread: 0 } : chat)) };
    });
  };
  return { room, state, markRead };
}

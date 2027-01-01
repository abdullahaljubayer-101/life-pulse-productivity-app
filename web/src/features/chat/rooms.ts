import { ApiError, ChatRoom, type AskApi } from "@life-pulse/shared";
import type { QueryClient } from "@tanstack/react-query";
import { getFromApi, sendToApi } from "../../api/client.ts";
import { plansKey } from "../plans/plans.ts";
import { openLive } from "./open-live.ts";

const allRooms = new WeakMap<QueryClient, Map<string, ChatRoom>>();

/** Each chat stays as it was while somebody is on another page. So it is there at once, and what waits is still sent. */
export function roomOf(queryClient: QueryClient, myId: string, groupId: string): ChatRoom {
  const rooms = allRooms.get(queryClient) ?? new Map<string, ChatRoom>();
  allRooms.set(queryClient, rooms);
  const key = `${myId} ${groupId}`;
  const known = rooms.get(key);
  // Somebody can come back into a group.
  if (known && !known.getState().isOver) return known;
  const readPlansAgain = () => void queryClient.invalidateQueries({ queryKey: plansKey });
  const ask: AskApi = async (method, path, schema, body) => {
    try {
      return await (method === "GET" ? getFromApi(path, schema) : sendToApi(method, path, schema, body));
    } catch (error) {
      // For example a guest, when the demo is over. The page asks for itself then, and hears it too.
      if (error instanceof ApiError && error.code === "not_signed_in") readPlansAgain();
      throw error;
    }
  };
  const room = new ChatRoom({ groupId, myId, ask, openLive, onGroupChanged: readPlansAgain, onOver: readPlansAgain });
  rooms.set(key, room);
  return room;
}

/** Nothing of one person is left for the next one. */
export function stopChats(queryClient: QueryClient): void {
  for (const room of allRooms.get(queryClient)?.values() ?? []) room.stop();
  allRooms.delete(queryClient);
}

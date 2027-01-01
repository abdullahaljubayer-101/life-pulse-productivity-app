import type { OpenLive } from "./chat-room.ts";

// What this needs of the package @supabase/realtime-js. Both apps give it their own copy.
interface ClientChannel {
  on: (type: "broadcast", filter: { event: "*" }, listener: (message: { event: string; payload?: unknown }) => void) => unknown;
  subscribe: (listener: (status: string) => void) => unknown;
}
interface Client {
  setAuth: (token: string) => Promise<void>;
  channel: (name: string, options: { config: { private: boolean } }) => ClientChannel;
  disconnect: () => unknown;
}
type ClientClass = new (address: string, options: { params: Record<string, string> }) => Client;

/**
 * Listens on one private channel of Supabase Realtime. The package would connect again by itself, but always with the
 * same pass. So the first problem ends the connection, and the chat starts a new one with a new pass.
 */
export const liveWith =
  (RealtimeClient: ClientClass): OpenLive =>
  ({ url, key, channel: name, token }, { onOpen, onEvent, onEnd }) => {
    const client = new RealtimeClient(`${url.replace(/^http/, "ws")}/realtime/v1`, { params: { apikey: key } });
    let isOver = false;
    const close = () => {
      if (isOver) return;
      isOver = true;
      void client.disconnect();
    };
    // The pass has to be there before the first word, or the server refuses.
    void client.setAuth(token);
    const channel = client.channel(name, { config: { private: true } });
    channel.on("broadcast", { event: "*" }, ({ event, payload }) => {
      if (!isOver) onEvent(event, payload);
    });
    channel.subscribe((status) => {
      if (isOver) return;
      if (status === "SUBSCRIBED") return onOpen();
      close();
      onEnd();
    });
    return { renew: (next) => void client.setAuth(next), close };
  };

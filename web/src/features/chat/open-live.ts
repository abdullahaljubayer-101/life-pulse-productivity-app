import type { LiveConnection, OpenLive } from "@life-pulse/shared";

/** The package for live channels only comes when somebody opens a chat. */
export const openLive: OpenLive = (live, listener) => {
  let connection: LiveConnection | null = null;
  let isOver = false;
  import("./live.ts").then(
    (package_) => {
      if (!isOver) connection = package_.openLive(live, listener);
    },
    () => {
      if (!isOver) listener.onEnd();
    },
  );
  return {
    renew: (token) => connection?.renew(token),
    close: () => {
      isOver = true;
      connection?.close();
    },
  };
};

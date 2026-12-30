import { useEffect, useState } from "react";
import { askForPushToken, listenForPushToken, pushWorksHere } from "./push.ts";

export type PushState = "asking" | "ready" | "not-set-up" | "needs-installed-app";

/** Whether push messages can reach this phone. The address itself stays inside, because nothing uses it yet. */
export function usePushState(): PushState {
  const [state, setState] = useState<PushState>(pushWorksHere() ? "asking" : "needs-installed-app");

  useEffect(() => {
    let isOpen = true;
    const show = (next: PushState) => {
      if (isOpen) setState(next);
    };
    const stopListening = listenForPushToken(() => show("ready"));
    askForPushToken().then(
      (token) => show(token === null ? "needs-installed-app" : "ready"),
      // Without the settings for push in this build, the phone has no address to give.
      () => show("not-set-up"),
    );
    return () => {
      isOpen = false;
      stopListening();
    };
  }, []);

  return state;
}

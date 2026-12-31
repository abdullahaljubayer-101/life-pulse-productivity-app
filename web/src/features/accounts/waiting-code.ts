import { useState } from "react";
import { z } from "zod";

const waitingCodeSchema = z.object({ codeId: z.uuid(), email: z.string(), name: z.string().optional() });
export type WaitingCode = z.infer<typeof waitingCodeSchema>;

/** Remembers for which code the page is waiting, because a phone can close the page while somebody looks for the email. */
export function useWaitingCode(purpose: "sign-up" | "reset") {
  const key = `waiting-code:${purpose}`;
  const [waiting, setWaiting] = useState(() => read(key));
  return {
    waiting,
    waitFor: (code: WaitingCode | null) => {
      if (code) sessionStorage.setItem(key, JSON.stringify(code));
      else sessionStorage.removeItem(key);
      setWaiting(code);
    },
  };
}

function read(key: string): WaitingCode | null {
  try {
    return waitingCodeSchema.safeParse(JSON.parse(sessionStorage.getItem(key) ?? "null")).data ?? null;
  } catch {
    return null;
  }
}

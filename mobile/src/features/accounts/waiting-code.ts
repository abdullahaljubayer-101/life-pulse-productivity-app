import { useState } from "react";
import { z } from "zod";
import { safeStore } from "../session/safe-store.ts";

const waitingCodeSchema = z.object({ codeId: z.uuid(), email: z.string(), name: z.string().optional() });
export type WaitingCode = z.infer<typeof waitingCodeSchema>;

/** Remembers for which code the page is waiting, because a phone can stop the app while somebody looks for the email. */
export function useWaitingCode(purpose: "sign-up" | "reset") {
  const key = `code-${purpose}` as const;
  const [waiting, setWaiting] = useState(() => parse(safeStore.read(key)));
  return {
    waiting,
    waitFor: (code: WaitingCode | null) => {
      safeStore.write(key, code && JSON.stringify(code)).catch(() => undefined);
      setWaiting(code);
    },
  };
}

function parse(text: string | null): WaitingCode | null {
  try {
    return waitingCodeSchema.safeParse(JSON.parse(text ?? "null")).data ?? null;
  } catch {
    return null;
  }
}

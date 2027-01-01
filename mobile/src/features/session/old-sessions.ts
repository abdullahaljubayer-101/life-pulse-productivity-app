import { ApiError, doneSchema } from "@life-pulse/shared";
import { sendToApi } from "../../api/client.ts";
import { safeStore } from "./safe-store.ts";

// Somebody can log out without internet. Then everything of this person is gone from the phone at once, but the server
// does not know it yet. The old key waits in the safe place, and does one last thing: it ends the login on the server.

const read = (): string[] => JSON.parse(safeStore.read("old-sessions") ?? "[]") as string[];
const write = (sessions: string[]) => safeStore.write("old-sessions", sessions.length > 0 ? JSON.stringify(sessions) : null);

export const keepOldSession = (session: string): Promise<void> => write([...read(), session].slice(-10));

let running: Promise<void> | null = null;

/** Ends them on the server. The ones that do not get there wait for the next time. */
export function endOldSessions(): void {
  running ??= endAll()
    .catch((error: unknown) => console.warn("The old logins could not be ended", error))
    .finally(() => (running = null));
}
async function endAll(): Promise<void> {
  for (const session of read()) {
    try {
      await sendToApi("POST", "/auth/sign-out", doneSchema, undefined, { session });
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== "not_signed_in") continue;
    }
    await write(read().filter((one) => one !== session));
  }
}

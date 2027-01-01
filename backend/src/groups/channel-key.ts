import { randomUUID } from "node:crypto";

/** With a new key, the live channel has another name. Whoever has left does not know it. */
export const newChannelKey = (): string => randomUUID();

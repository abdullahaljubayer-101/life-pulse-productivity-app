import { rowKinds, type RowKind } from "@life-pulse/shared";

/** The last part of an answer has the marks of what is gone. */
export const parts = [...rowKinds, "deleted"] as const;
export type Part = RowKind | "deleted";

/** Where a phone is. For the phone, this is a text without a meaning, so it can change at any time. */
export interface Cursor {
  /** It knows everything up to this version. `nothing` for one that starts. */
  from: number;
  /** In the middle of a long answer: everything up to this version, in this part after this key. */
  rest: { to: number; part: Part; after: string } | null;
}
export const nothing = -1;

export const writeCursor = ({ from, rest }: Cursor): string => (rest ? [from, rest.to, rest.part, rest.after].join(":") : String(from));

/** `null` when it cannot be read. The phone then gets everything from the beginning. */
export function readCursor(text: string | null): Cursor | null {
  const [, from, to, part, after = ""] = /^(-1|\d+)(?::(\d+):(\w+):(.*))?$/.exec(text ?? "") ?? [];
  if (from === undefined) return null;
  if (to === undefined) return Number(from) === nothing ? null : { from: Number(from), rest: null };
  const known = parts.find((one) => one === part);
  return known ? { from: Number(from), rest: { to: Number(to), part: known, after } } : null;
}

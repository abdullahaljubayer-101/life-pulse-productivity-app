import { initialOf, personColor, type Member } from "@life-pulse/shared";
import { blockColors } from "./block-colors.ts";

/** The first letter of a member, always in the same colour. The name stands next to it. */
export function PersonMark({ person, members, size = 32 }: { person: { id: string; name: string } | null; members: Member[]; size?: number }) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${person ? blockColors[personColor(person.id, members)] : "bg-quiet-surface text-quiet-text"}`}
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {person ? initialOf(person.name) : "?"}
    </span>
  );
}

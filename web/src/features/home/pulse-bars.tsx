import { pulseBars } from "@life-pulse/shared";

/** The bars of the logo as a picture of the day: one for each to-do, and full when it is done. */
export function PulseBars({ done, all }: { done: number; all: number }) {
  return (
    <div aria-hidden className="flex h-16 items-end gap-1.5 lg:hidden">
      {pulseBars(done, all).map(({ height, isDone }, place) => (
        <span key={place} style={{ height: `${height * 100}%` }} className={`w-5 rounded-full border-2 border-on-block ${isDone ? "bg-on-block" : ""}`} />
      ))}
    </div>
  );
}

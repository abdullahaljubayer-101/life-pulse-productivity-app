import { ProgressBar } from "./progress-bar.tsx";

/** With more than this, the dots would be too small to count. */
const mostDots = 12;

/** One dot for each to-do of a project, on a coloured block. A big project gets a bar. */
export function Dots({ done, all }: { done: number; all: number }) {
  if (all > mostDots) return <ProgressBar label="Done" share={done / all} />;
  return (
    <div role="img" aria-label={`${done} of ${all} done`} className="flex max-w-md gap-1.5">
      {Array.from({ length: all }, (_, place) => (
        <span key={place} className={`h-6 max-w-8 grow rounded-full border-2 border-on-block ${place < done ? "bg-on-block" : ""}`} />
      ))}
    </div>
  );
}

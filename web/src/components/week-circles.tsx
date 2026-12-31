import { weekText, type WeekDay } from "@life-pulse/shared";

/** One circle for each day of this week, in the colour of the text around it. */
export function WeekCircles({ week, isSmall = false }: { week: WeekDay[]; isSmall?: boolean }) {
  return (
    <div role="img" aria-label={weekText(week)} className="flex max-w-md justify-between gap-1">
      {week.map(({ day, name, isDone, isToday }) => (
        <span key={day} className={`flex min-w-0 grow basis-0 flex-col items-center gap-1 font-semibold ${isSmall ? "max-w-9 text-xs" : "max-w-11 text-sm"}`}>
          <span className={`aspect-square w-full rounded-full border-2 border-current ${isDone ? "bg-current" : isToday ? "" : "opacity-35"}`} />
          {name.slice(0, 1)}
        </span>
      ))}
    </div>
  );
}

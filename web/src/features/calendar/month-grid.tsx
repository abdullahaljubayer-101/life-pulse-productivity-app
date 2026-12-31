import { longDayText, monthText, partsOfDay, weekdayNames, weeksOfMonth, type CalendarItem, type Day } from "@life-pulse/shared";

interface MonthGridProps {
  /** The chosen day. Its month is shown. */
  day: Day;
  today: Day;
  /** Not there while the month is loading. */
  items: Map<Day, CalendarItem[]> | undefined;
  onChoose: (day: Day) => void;
}

const dotColors = { todo: "bg-todos", project: "bg-projects", habit: "bg-habits", entry: "bg-money" };
const mostDots = 4;

export function MonthGrid({ day, today, items, onChoose }: MonthGridProps) {
  return (
    <table className="w-full table-fixed border-separate border-spacing-[2px]" aria-label={monthText(day)}>
      <thead>
        <tr>
          {weekdayNames.map((name) => (
            <th key={name} scope="col" abbr={name} className="pb-1 text-[min(0.875rem,4vw)] font-normal text-quiet-text">
              {name.slice(0, 3)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {weeksOfMonth(day).map((week, place) => (
          <tr key={place}>
            {week.map((one, weekday) => (
              <td key={weekday} className="p-0 text-center">
                {one && <DayButton day={one} isChosen={one === day} today={today} items={items?.get(one) ?? []} onChoose={onChoose} />}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface DayButtonProps {
  day: Day;
  isChosen: boolean;
  today: Day;
  items: CalendarItem[];
  onChoose: (day: Day) => void;
}

function DayButton({ day, isChosen, today, items, onChoose }: DayButtonProps) {
  const count = items.length === 0 ? "" : `, ${items.length} ${items.length === 1 ? "thing" : "things"}`;
  // Each kind once, and then more of the same, so a deadline is never hidden behind many to-dos.
  const kinds = [...new Set(items.map(({ kind }) => kind)), ...items.map(({ kind }) => kind)].slice(0, Math.min(items.length, mostDots));
  return (
    <button
      type="button"
      aria-label={`${longDayText(day, today)}${count}`}
      aria-pressed={isChosen}
      aria-current={day === today ? "date" : undefined}
      onClick={() => onChoose(day)}
      className="group mx-auto flex h-12 w-full max-w-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl font-medium hover:bg-quiet-surface aria-pressed:bg-text aria-pressed:text-background lg:h-14"
    >
      <span className="leading-none group-aria-[current=date]:font-bold group-aria-[current=date]:underline group-aria-[current=date]:underline-offset-4">
        {partsOfDay(day).date}
      </span>
      <span aria-hidden className="flex h-1.5 gap-0.5">
        {kinds.map((kind, place) => (
          <span key={place} className={`size-1.5 rounded-full ${dotColors[kind]}`} />
        ))}
      </span>
    </button>
  );
}

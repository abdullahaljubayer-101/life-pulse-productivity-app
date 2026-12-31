import { calendarTime, placeOfKind, type CalendarItem } from "@life-pulse/shared";
import { Link } from "react-router";
import { blockColors } from "../../components/block-colors.ts";
import { useHere } from "../plans/use-back.ts";

/** One line below the month, in the colour of its part of the app. */
export function DayItem({ item }: { item: CalendarItem }) {
  const { id, title, isDone, amount } = item;
  const place = placeOfKind[item.kind];
  const here = useHere();
  return (
    <Link
      to={`/${place}/${id}`}
      state={here}
      className={`flex min-h-12 flex-wrap items-center gap-x-3 rounded-2xl px-4 py-2.5 transition-opacity hover:opacity-90 ${blockColors[place]}`}
    >
      <span className="w-18 shrink-0 text-sm">{calendarTime(item)}</span>
      <span className={`min-w-0 grow basis-24 font-medium wrap-anywhere ${isDone ? "line-through" : ""}`}>{title}</span>
      {isDone && <span className="shrink-0 text-sm">Done</span>}
      {amount && <span className="max-w-full text-sm font-medium wrap-anywhere">{amount}</span>}
    </Link>
  );
}

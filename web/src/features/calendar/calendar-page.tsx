import {
  addMonths, calendarItems, dayFrom, dayIn, daysInMonth, isDay, longDayText, monthText, partsOfDay, planTexts, type CalendarItem, type Day,
} from "@life-pulse/shared";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useMemo } from "react";
import { useSearchParams } from "react-router";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { Button, ButtonLink } from "../../components/button.tsx";
import { DayTabs } from "../../components/day-tabs.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { SearchLink } from "../../components/search-link.tsx";
import { calendarQuery } from "../plans/plans.ts";
import { useTodos } from "../plans/use-todos.ts";
import { useProfile } from "../session/use-session.ts";
import { DayItem } from "./day-item.tsx";
import { MonthGrid } from "./month-grid.tsx";

/** The chosen day is in the address, so it is still chosen after a look at a to-do. */
export function CalendarPage() {
  usePageTitle("Calendar");
  const { timeZone } = useProfile();
  const today = dayIn(timeZone, new Date());
  const [params, setParams] = useSearchParams();
  const asked = params.get("day") ?? "";
  const day = isDay(asked) ? asked : today;
  const choose = (next: Day) => setParams(next === today ? {} : { day: next }, { replace: true });

  const { year, month } = partsOfDay(day);
  const [from, to] = [dayFrom(year, month, 1), dayFrom(year, month, daysInMonth(year, month))];
  const { data, ...question } = useTodos(calendarQuery(from, to));
  const items = useMemo(() => data && calendarItems(data, { from, to, today }), [data, from, to, today]);

  return (
    <>
      <PageHeader title={monthText(day)} color="quietSurface" action={<SearchLink />}>
        <DayTabs on="quiet" />
        <div className="flex flex-wrap gap-2">
          <Button look="outline" className="px-3" aria-label="Month before" onClick={() => choose(addMonths(day, -1))}>
            <ChevronLeft aria-hidden size={20} />
          </Button>
          <Button look="outline" className="px-3" aria-label="Next month" onClick={() => choose(addMonths(day, 1))}>
            <ChevronRight aria-hidden size={20} />
          </Button>
          <Button look="outline" disabled={day === today} onClick={() => choose(today)}>
            Go to today
          </Button>
        </div>
      </PageHeader>
      <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr] lg:gap-8">
        <MonthGrid day={day} today={today} items={items} onChoose={choose} />
        <Answer question={{ data: items, ...question }}>{(loaded) => <DayPart day={day} today={today} items={loaded.get(day) ?? []} />}</Answer>
      </div>
    </>
  );
}

function DayPart({ day, today, items }: { day: Day; today: Day; items: CalendarItem[] }) {
  return (
    <section className="flex min-w-0 flex-col gap-3 px-1">
      <h2 aria-live="polite" className="text-xl font-semibold">
        {longDayText(day, today)}
      </h2>
      {items.length === 0 && <p className="text-quiet-text">{planTexts.nothingOnDay}</p>}
      <ul className="flex flex-col gap-2 empty:hidden">
        {items.map((item) => (
          <li key={item.key}>
            <DayItem item={item} />
          </li>
        ))}
      </ul>
      <ButtonLink to={`/todos/new?day=${day}`} look="quiet" className="self-start">
        <Plus aria-hidden size={18} />
        Add a to-do on this day
      </ButtonLink>
    </section>
  );
}

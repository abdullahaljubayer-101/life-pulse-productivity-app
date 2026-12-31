import {
  calendarItems, calendarTime, dayFrom, dayIn, daysInMonth, longDayText, monthText, partsOfDay, placeOfKind, planTexts, type CalendarItem,
  type Day,
} from "@life-pulse/shared";
import { useRouter } from "expo-router";
import { Plus } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { Answer } from "../../../components/answer.tsx";
import { AppText } from "../../../components/app-text.tsx";
import { blockColors } from "../../../components/block-colors.ts";
import { Button } from "../../../components/button.tsx";
import { DayTabs } from "../../../components/day-tabs.tsx";
import { HeaderSearch } from "../../../components/header-search.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { MonthArrows, MonthGrid } from "../../../features/calendar/month-grid.tsx";
import { calendarQuery } from "../../../features/plans/plans.ts";
import { useTodos } from "../../../features/plans/use-todos.ts";
import { useProfile } from "../../../features/session/use-session.ts";

export default function CalendarScreen() {
  const { timeZone } = useProfile();
  const today = dayIn(timeZone, new Date());
  // Nothing is chosen at first, so the page is about the new day when the app stays open over midnight.
  const [chosen, choose] = useState<Day | null>(null);
  const day = chosen ?? today;

  const { year, month } = partsOfDay(day);
  const [from, to] = [dayFrom(year, month, 1), dayFrom(year, month, daysInMonth(year, month))];
  const { data, ...question } = useTodos(calendarQuery(from, to));
  const items = useMemo(() => data && calendarItems(data, { from, to, today }), [data, from, to, today]);

  const header = (
    <PageHeader title={monthText(day)} color="quietSurface" action={<HeaderSearch color="text" />}>
      <DayTabs on="quiet" />
    </PageHeader>
  );
  return (
    <Page header={header}>
      <View className="flex-row flex-wrap items-center justify-between gap-2 px-1">
        <MonthArrows month={day} onChange={choose} />
        <Button title="Go to today" look="quiet" disabled={day === today} onPress={() => choose(null)} />
      </View>
      <MonthGrid month={day} chosen={day} today={today} kindsOn={(one) => (items?.get(one) ?? []).map(({ kind }) => kind)} onChoose={choose} />
      <Answer question={{ data: items, ...question }}>{(loaded) => <DayPart day={day} today={today} items={loaded.get(day) ?? []} />}</Answer>
    </Page>
  );
}

function DayPart({ day, today, items }: { day: Day; today: Day; items: CalendarItem[] }) {
  const router = useRouter();
  return (
    <View className="gap-2 px-1 pt-2">
      <AppText accessibilityRole="header" accessibilityLiveRegion="polite" weight="semibold" className="text-xl">
        {longDayText(day, today)}
      </AppText>
      {items.length === 0 && <AppText color="quiet">{planTexts.nothingOnDay}</AppText>}
      {items.map((item) => (
        <DayItem key={item.key} item={item} />
      ))}
      <Button
        title="Add a to-do on this day"
        icon={Plus}
        look="quiet"
        role="link"
        onPress={() => router.push(`/todos/new?day=${day}`)}
        className="mt-1 self-start"
      />
    </View>
  );
}

/** One line below the month, in the colour of its part of the app. */
function DayItem({ item }: { item: CalendarItem }) {
  const router = useRouter();
  const { id, title, isDone, amount } = item;
  const [when, place] = [calendarTime(item), placeOfKind[item.kind]];
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={[when, title, amount, isDone && "done"].filter(Boolean).join(", ")}
      onPress={() => router.push(`/${place}/${id}`)}
      className={`min-h-12 flex-row items-center gap-3 rounded-2xl px-4 py-2.5 active:opacity-90 ${blockColors[place]}`}
    >
      <AppText maxFontSizeMultiplier={1.4} color="block" className="min-w-18 text-sm">
        {when}
      </AppText>
      <AppText weight="medium" color="block" className={`flex-1 text-base ${isDone ? "line-through" : ""}`}>
        {title}
      </AppText>
      {isDone && (
        <AppText color="block" className="text-sm">
          Done
        </AppText>
      )}
      {amount && (
        <AppText weight="medium" color="block" className="shrink text-sm">
          {amount}
        </AppText>
      )}
    </Pressable>
  );
}

import { addMonths, longDayText, monthText, partsOfDay, weekdayNames, weeksOfMonth, type CalendarKind, type Day } from "@life-pulse/shared";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { AppText } from "../../components/app-text.tsx";
import { RoundButton } from "../../components/round-button.tsx";

interface MonthGridProps {
  /** A day of the month that is shown. */
  month: Day;
  chosen: Day | null;
  today: Day;
  /** Later days cannot be chosen. */
  last?: Day;
  /** What is on each day, for the dots below the number. */
  kindsOn?: (day: Day) => CalendarKind[];
  onChoose: (day: Day) => void;
}

const dotColors = { todo: "bg-todos", project: "bg-projects", habit: "bg-habits", entry: "bg-money" };
const mostDots = 4;

/** One month, for the calendar and to choose a date. The week starts on Monday. */
export function MonthGrid({ month, chosen, today, last, kindsOn = () => [], onChoose }: MonthGridProps) {
  return (
    <View>
      <View className="flex-row pb-1" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {weekdayNames.map((name) => (
          <AppText key={name} maxFontSizeMultiplier={1.2} color="quiet" className="flex-1 text-center text-sm">
            {name.slice(0, 3)}
          </AppText>
        ))}
      </View>
      {weeksOfMonth(month).map((week, place) => (
        <View key={place} className="flex-row">
          {week.map((day, weekday) =>
            day ? (
              <DayButton
                key={day}
                day={day}
                isChosen={day === chosen}
                today={today}
                disabled={last !== undefined && day > last}
                kinds={kindsOn(day)}
                onChoose={onChoose}
              />
            ) : (
              <View key={weekday} className="flex-1" />
            ),
          )}
        </View>
      ))}
    </View>
  );
}

interface DayButtonProps {
  day: Day;
  isChosen: boolean;
  today: Day;
  disabled: boolean;
  kinds: CalendarKind[];
  onChoose: (day: Day) => void;
}

function DayButton({ day, isChosen, today, disabled, kinds, onChoose }: DayButtonProps) {
  const count = kinds.length === 0 ? "" : `, ${kinds.length} ${kinds.length === 1 ? "thing" : "things"}`;
  // Each kind once, and then more of the same, so a deadline is never hidden behind many to-dos.
  const dots = [...new Set(kinds), ...kinds].slice(0, Math.min(kinds.length, mostDots));
  const isToday = day === today;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${longDayText(day, today)}${isToday ? ", today" : ""}${count}`}
      accessibilityState={{ selected: isChosen, disabled }}
      disabled={disabled}
      onPress={() => onChoose(day)}
      className={`h-12 flex-1 items-center justify-center gap-1 rounded-2xl active:opacity-70 ${isChosen ? "bg-text" : ""} ${disabled ? "opacity-35" : ""}`}
    >
      <AppText
        maxFontSizeMultiplier={1.3}
        weight={isToday ? "bold" : "medium"}
        color={isChosen ? "inverse" : "text"}
        className={`text-base leading-5 ${isToday ? "underline" : ""}`}
      >
        {partsOfDay(day).date}
      </AppText>
      <View className="h-1.5 flex-row gap-0.5">
        {dots.map((kind, place) => (
          <View key={place} className={`size-1.5 rounded-full ${dotColors[kind]}`} />
        ))}
      </View>
    </Pressable>
  );
}

interface MonthArrowsProps {
  month: Day;
  last?: Day;
  onChange: (month: Day) => void;
}

/** Goes to the month before and after. */
export function MonthArrows({ month, last, onChange }: MonthArrowsProps) {
  const isLast = last !== undefined && month.slice(0, 7) >= last.slice(0, 7);
  return (
    <View className="flex-row gap-2">
      <RoundButton icon={ChevronLeft} label="Month before" onPress={() => onChange(addMonths(month, -1))} />
      <RoundButton icon={ChevronRight} label="Next month" disabled={isLast} onPress={() => onChange(addMonths(month, 1))} />
    </View>
  );
}

/** The name of the month between its arrows, inside a form. */
export function MonthChooser({ month, last, onChange }: MonthArrowsProps) {
  return (
    <View className="flex-row items-center justify-between gap-2 pb-2">
      <AppText weight="semibold" className="shrink text-base">
        {monthText(month)}
      </AppText>
      <MonthArrows month={month} last={last} onChange={onChange} />
    </View>
  );
}

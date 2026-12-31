import { dayIn, longDayText, type Day } from "@life-pulse/shared";
import { CalendarDays } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { MonthChooser, MonthGrid } from "../features/calendar/month-grid.tsx";
import { useProfile } from "../features/session/use-session.ts";
import { Button } from "./button.tsx";
import { FieldBox } from "./field-box.tsx";

interface DateFieldProps {
  label: string;
  hint?: string;
  error?: string;
  /** An empty text means that there is no date. */
  value: Day;
  /** Later days cannot be chosen. */
  last?: Day;
  /** Then there is no button to have no date. */
  isRequired?: boolean;
  onChange: (day: Day) => void;
}

/** Shows the date, and opens a month to choose another one. The same on both systems, without a native package. */
export function DateField({ label, hint, error, value, last, isRequired = false, onChange }: DateFieldProps) {
  const { timeZone } = useProfile();
  const today = dayIn(timeZone, new Date());
  const [isOpen, setIsOpen] = useState(false);
  const [month, setMonth] = useState<Day>(value || today);

  const toggle = () => {
    setMonth(value || today);
    setIsOpen(!isOpen);
  };
  const choose = (day: Day) => {
    onChange(day);
    setIsOpen(false);
  };
  return (
    <FieldBox label={label} hint={hint} error={error} value={value ? longDayText(value, today) : "No date"} icon={CalendarDays} isOpen={isOpen} onPress={toggle}>
      <View className="rounded-block border-2 border-line p-3">
        <MonthChooser month={month} last={last} onChange={setMonth} />
        <MonthGrid month={month} chosen={value || null} today={today} last={last} onChoose={choose} />
        {value !== "" && !isRequired && <Button title="No date" look="quiet" onPress={() => choose("")} className="mt-2 self-start" />}
      </View>
    </FieldBox>
  );
}

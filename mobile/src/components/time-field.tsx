import { timeText, type Time } from "@life-pulse/shared";
import { Clock } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { AppText } from "./app-text.tsx";
import { Button } from "./button.tsx";
import { Chip } from "./chip.tsx";
import { FieldBox } from "./field-box.tsx";

interface TimeFieldProps {
  label: string;
  hint?: string;
  error?: string;
  /** An empty text means that there is no time. */
  value: Time;
  /** What stands there without a time. */
  without?: string;
  onChange: (time: Time) => void;
}

const hours = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const minutes = Array.from({ length: 12 }, (_, step) => step * 5);
const pad = (number: number) => String(number).padStart(2, "0");
/** Where the chooser starts, because most plans are for the day. */
const start = "09:00";

/** Shows the time, and opens the hours and minutes to choose another one. */
export function TimeField({ label, hint, error, value, without = "Any time", onChange }: TimeFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [hour = 0, minute = 0] = (value || start).split(":").map(Number);
  const isAfternoon = hour >= 12;
  const set = (nextHour: number, nextMinute: number) => onChange(`${pad(nextHour)}:${pad(nextMinute)}`);
  const isOn = value !== "";

  return (
    <FieldBox label={label} hint={hint} error={error} value={isOn ? timeText(value) : without} icon={Clock} isOpen={isOpen} onPress={() => setIsOpen(!isOpen)}>
      <View className="gap-3 rounded-block border-2 border-line p-3">
        <View accessibilityRole="radiogroup" className="flex-row gap-2">
          <Chip title="am" isOn={isOn && !isAfternoon} onPress={() => set(hour % 12, minute)} />
          <Chip title="pm" isOn={isOn && isAfternoon} onPress={() => set((hour % 12) + 12, minute)} />
        </View>
        <Choices name="Hour">
          {hours.map((one) => {
            const inDay = (one % 12) + (isAfternoon ? 12 : 0);
            return <Chip key={one} title={String(one)} label={`${one} ${isAfternoon ? "pm" : "am"}`} isOn={isOn && inDay === hour} onPress={() => set(inDay, minute)} className="w-[15%]" />;
          })}
        </Choices>
        <Choices name="Minute">
          {minutes.map((one) => (
            <Chip key={one} title={pad(one)} label={`${one} minutes`} isOn={isOn && one === minute} onPress={() => set(hour, one)} className="w-[15%]" />
          ))}
        </Choices>
        <View className="flex-row flex-wrap gap-2">
          <Button title="Use this time" disabled={!isOn} onPress={() => setIsOpen(false)} />
          <Button
            title={without}
            look="quiet"
            onPress={() => {
              onChange("");
              setIsOpen(false);
            }}
          />
        </View>
      </View>
    </FieldBox>
  );
}

function Choices({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={name} className="gap-1.5">
      <AppText className="text-sm">{name}</AppText>
      <View className="flex-row flex-wrap justify-between gap-y-1.5">{children}</View>
    </View>
  );
}

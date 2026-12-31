import {
  addDays, amountLabel, changeEntryForm, dayIn, entryInputOf, kindOptions, maxNoteLength, moneyCategoryOptions, newEntrySchema, type Currency,
  type Entry, type EntryForm as Inputs, type NewEntry,
} from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { ChoiceRow } from "../../components/choice-row.tsx";
import { Chip } from "../../components/chip.tsx";
import { DateField } from "../../components/date-field.tsx";
import { FormEnd } from "../../components/form-end.tsx";
import { PickField } from "../../components/pick-field.tsx";
import { TextField } from "../../components/text-field.tsx";
import { TimeField } from "../../components/time-field.tsx";
import { useSend } from "../../components/use-form.ts";
import { categoriesQuery } from "../plans/plans.ts";
import { useProfile } from "../session/use-session.ts";

interface EntryFormProps {
  first: Inputs;
  /** Stands next to the amount and is saved with it. */
  currency: Currency;
  button: string;
  send: (input: NewEntry) => Promise<Entry>;
  onDone: (entry: Entry) => unknown;
}

const names = ["amount", "note", "categoryId", "day", "time"];

/** For a new entry and for one that is there already. */
export function EntryForm({ first, currency, button, send, onDone }: EntryFormProps) {
  const { timeZone } = useProfile();
  const today = dayIn(timeZone, new Date());
  const [inputs, setInputs] = useState(first);
  const change = (some: Partial<Inputs>) => setInputs((before) => changeEntryForm(before, some));
  const { errors, submit, message, isSending } = useSend({ names, schema: newEntrySchema, send, onDone });
  const { data: { money = [] } = {} } = useQuery(categoriesQuery);
  const shortcuts = [
    { name: "Today", day: today },
    { name: "Yesterday", day: addDays(today, -1) },
  ];

  return (
    <View className="gap-5 px-1">
      <ChoiceRow label="What is it?" choices={kindOptions} value={inputs.kind} onChange={(kind) => change({ kind })} />
      <TextField
        label={amountLabel(currency)}
        keyboardType="decimal-pad"
        value={inputs.amount}
        error={errors.amount}
        onChangeText={(amount) => change({ amount })}
      />
      <TextField
        label="What for? (you can leave it empty)"
        maxLength={maxNoteLength}
        value={inputs.note}
        error={errors.note}
        onChangeText={(note) => change({ note })}
      />
      <PickField
        label="Category"
        choices={moneyCategoryOptions(money, inputs.kind)}
        value={inputs.categoryId}
        error={errors.categoryId}
        onChange={(categoryId) => change({ categoryId })}
      />
      <View className="gap-3">
        <DateField label="Date" isRequired last={today} value={inputs.day} error={errors.day} onChange={(day) => change({ day })} />
        <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-2">
          {shortcuts.map(({ name, day }) => (
            <Chip key={name} title={name} isOn={inputs.day === day} onPress={() => change({ day })} />
          ))}
        </View>
      </View>
      <TimeField label="Time" without="No time" value={inputs.time} error={errors.time} onChange={(time) => change({ time })} />
      <FormEnd button={button} form={{ submit: () => submit(entryInputOf(inputs, currency)), message, isSending }} />
    </View>
  );
}

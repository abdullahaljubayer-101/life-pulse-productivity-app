import {
  addDays, amountLabel, changeEntryForm, dayIn, entryInputOf, kindOptions, maxNoteLength, moneyCategoryOptions, newEntrySchema, type Currency,
  type Entry, type EntryForm as Inputs, type NewEntry,
} from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ChoiceRow } from "../../components/choice-row.tsx";
import { FormEnd } from "../../components/form-end.tsx";
import { SelectField } from "../../components/select-field.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";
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

/** For a new entry and for one that is there already. */
export function EntryForm({ first, currency, button, send, onDone }: EntryFormProps) {
  const { timeZone } = useProfile();
  const today = dayIn(timeZone, new Date());
  const [inputs, setInputs] = useState(first);
  const change = (some: Partial<Inputs>) => setInputs((before) => changeEntryForm(before, some));
  const { form, errors, message, isSending } = useForm({ schema: newEntrySchema, read: () => entryInputOf(inputs, currency), send, onDone });
  const { data: { money = [] } = {} } = useQuery(categoriesQuery);
  const shortcuts = [
    { name: "Today", day: today },
    { name: "Yesterday", day: addDays(today, -1) },
  ];

  return (
    <form {...form} className="flex max-w-2xl flex-col gap-5 px-1">
      <ChoiceRow label="What is it?" choices={kindOptions} value={inputs.kind} onChange={(kind) => change({ kind })} />
      <TextField
        label={amountLabel(currency)}
        name="amount"
        inputMode="decimal"
        autoComplete="off"
        value={inputs.amount}
        error={errors.amount}
        className="max-w-sm"
        onChange={(event) => change({ amount: event.target.value })}
      />
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <TextField
          label="What for? (you can leave it empty)"
          name="note"
          maxLength={maxNoteLength}
          value={inputs.note}
          error={errors.note}
          onChange={(event) => change({ note: event.target.value })}
        />
        <SelectField
          label="Category"
          name="categoryId"
          choices={moneyCategoryOptions(money, inputs.kind)}
          value={inputs.categoryId}
          error={errors.categoryId}
          onChange={(event) => change({ categoryId: event.target.value })}
        />
      </div>
      <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
        <TextField label="Date" name="day" type="date" max={today} value={inputs.day} error={errors.day} onChange={(event) => change({ day: event.target.value })} />
        <div role="group" aria-label="Quick dates" className="flex flex-wrap gap-2 sm:col-span-2 sm:row-start-2">
          {shortcuts.map(({ name, day }) => (
            <button
              key={name}
              type="button"
              aria-pressed={inputs.day === day}
              onClick={() => change({ day })}
              className="min-h-touch cursor-pointer rounded-full border-2 border-text px-4 text-sm font-semibold aria-pressed:bg-text aria-pressed:text-background"
            >
              {name}
            </button>
          ))}
        </div>
        <TextField
          label="Time (you can leave it empty)"
          name="time"
          type="time"
          value={inputs.time}
          error={errors.time}
          onChange={(event) => change({ time: event.target.value })}
        />
      </div>
      <FormEnd button={button} message={message} isSending={isSending} />
    </form>
  );
}

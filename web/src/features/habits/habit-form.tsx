import { habitInputOf, habitLengths, habitTexts, newHabitSchema, oftenOptions, type Habit, type HabitForm as Inputs, type NewHabit } from "@life-pulse/shared";
import { useState } from "react";
import { ChoiceRow } from "../../components/choice-row.tsx";
import { FormEnd } from "../../components/form-end.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";

interface HabitFormProps {
  first: Inputs;
  button: string;
  send: (input: NewHabit) => Promise<Habit>;
  onDone: () => unknown;
}

/** For a new habit and for one that is there already. */
export function HabitForm({ first, button, send, onDone }: HabitFormProps) {
  const [inputs, setInputs] = useState(first);
  const change = (some: Partial<Inputs>) => setInputs((before) => ({ ...before, ...some }));
  const { form, errors, message, isSending } = useForm({ schema: newHabitSchema, read: () => habitInputOf(inputs), send, onDone });
  return (
    <form {...form} className="flex max-w-2xl flex-col gap-5">
      <TextField
        label="What do you want to do every day?"
        name="name"
        maxLength={habitLengths.name}
        value={inputs.name}
        error={errors.name}
        onChange={(event) => change({ name: event.target.value })}
      />
      <ChoiceRow label="How often?" choices={oftenOptions} value={inputs.often} onChange={(often) => change({ often })} />
      {inputs.often === "counted" && (
        <div className="grid items-start gap-5 sm:grid-cols-2">
          <TextField
            label="How many times a day?"
            name="goal"
            inputMode="numeric"
            autoComplete="off"
            value={inputs.goal}
            hint={habitTexts.goalHint}
            error={errors.goal}
            onChange={(event) => change({ goal: event.target.value })}
          />
          <TextField
            label="What do you count?"
            name="unit"
            maxLength={habitLengths.unit}
            value={inputs.unit}
            hint="Like glasses or pages. You can leave it empty."
            error={errors.unit}
            onChange={(event) => change({ unit: event.target.value })}
          />
        </div>
      )}
      <TextField
        label="Reminder (you can leave it empty)"
        name="reminderTime"
        type="time"
        value={inputs.reminderTime}
        hint={habitTexts.reminder}
        error={errors.reminderTime}
        className="max-w-sm"
        onChange={(event) => change({ reminderTime: event.target.value })}
      />
      <FormEnd button={button} message={message} isSending={isSending} />
    </form>
  );
}

import {
  addDays, categoryOptions, changeTodoForm, dayIn, maxLengths, maxSteps, newTodoSchema, planTexts, priorityOptions, projectOptions, reminderOptions,
  repeatOf, repeatOptions, shortMonthText, startsOnOtherDay, todoInputOf, type ChangeTodo, type Todo, type TodoForm as Inputs,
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
import { RemindersOff } from "../notifications/reminders-off.tsx";
import { categoriesQuery, projectsQuery } from "../plans/plans.ts";
import { useProfile } from "../session/use-session.ts";
import { StepsField } from "./steps-field.tsx";
import { WeekdaysField } from "./weekdays-field.tsx";

interface TodoFormProps {
  first: Inputs;
  button: string;
  send: (input: ChangeTodo) => Promise<Todo>;
  onDone: () => unknown;
}

const names = ["title", "notes", "dueDay", "dueTime", "categoryId", "projectId", "repeat", "reminderMinutes"];

/** For a new to-do and for one that is there already. */
export function TodoForm({ first, button, send, onDone }: TodoFormProps) {
  const [inputs, setInputs] = useState(first);
  const change = (some: Partial<Inputs>) => setInputs((before) => changeTodoForm(before, some));
  const { errors, submit, message, isSending } = useSend({ names, schema: newTodoSchema, send, onDone });
  const { data: { projects = [] } = {} } = useQuery(projectsQuery);
  const { data: { categories = [] } = {} } = useQuery(categoriesQuery);

  return (
    <View className="gap-5 px-1">
      <TextField
        label="What do you want to do?"
        maxLength={maxLengths.title}
        value={inputs.title}
        error={errors.title}
        onChangeText={(title) => change({ title })}
      />
      <WhenPart inputs={inputs} change={change} errors={errors} />
      <ChoiceRow label="Priority" choices={priorityOptions} value={inputs.priority} onChange={(priority) => change({ priority })} />
      <PickField
        label="Category"
        choices={categoryOptions(categories)}
        value={inputs.categoryId}
        error={errors.categoryId}
        onChange={(categoryId) => change({ categoryId })}
      />
      <PickField
        label="Project"
        choices={projectOptions(projects)}
        value={inputs.projectId}
        error={errors.projectId}
        onChange={(projectId) => change({ projectId })}
      />
      <StepsField steps={inputs.steps} most={maxSteps} onChange={(steps) => change({ steps })} />
      <TextField
        label="Notes"
        multiline
        maxLength={maxLengths.notes}
        value={inputs.notes}
        error={errors.notes}
        onChangeText={(notes) => change({ notes })}
      />
      <FormEnd button={button} form={{ submit: () => submit(todoInputOf(inputs)), message, isSending }} />
    </View>
  );
}

interface PartProps {
  inputs: Inputs;
  change: (some: Partial<Inputs>) => void;
  errors: Record<string, string>;
}

function WhenPart({ inputs, change, errors }: PartProps) {
  const { timeZone } = useProfile();
  const today = dayIn(timeZone, new Date());
  const { dueDay, dueTime, reminder } = inputs;
  const shortcuts = [
    { name: "Today", day: today },
    { name: "Tomorrow", day: addDays(today, 1) },
  ];
  return (
    <>
      <View className="gap-3">
        <DateField label="Date" value={dueDay} error={errors.dueDay} onChange={(day) => change({ dueDay: day })} />
        <View accessibilityRole="radiogroup" className="flex-row flex-wrap gap-2">
          {shortcuts.map(({ name, day }) => (
            <Chip key={name} title={name} isOn={dueDay === day} onPress={() => change({ dueDay: day })} />
          ))}
        </View>
      </View>
      {dueDay !== "" && (
        <>
          <TimeField label="Time" value={dueTime} error={errors.dueTime} onChange={(time) => change({ dueTime: time })} />
          <RepeatPart inputs={inputs} change={change} errors={errors} />
          <PickField
            label="Reminder"
            choices={reminderOptions(dueTime)}
            value={reminder}
            error={errors.reminderMinutes}
            onChange={(value) => change({ reminder: value })}
          />
          {reminder !== "" && <RemindersOff />}
        </>
      )}
    </>
  );
}

function RepeatPart({ inputs, change, errors }: PartProps) {
  const { dueDay, every, weekdays, until } = inputs;
  const choice = repeatOf(inputs);
  const hasNoDays = every === "week" && weekdays.length === 0;
  return (
    <>
      <PickField
        label="Repeat"
        choices={repeatOptions}
        value={every}
        hint={choice ? (shortMonthText(choice, dueDay) ?? undefined) : undefined}
        onChange={(value) => change({ every: value })}
      />
      {every === "week" && (
        <WeekdaysField
          value={weekdays}
          error={hasNoDays ? errors.repeat : undefined}
          hint={startsOnOtherDay(inputs) ? planTexts.otherFirstDay : undefined}
          onChange={(days) => change({ weekdays: days })}
        />
      )}
      {choice && (
        <DateField label="Until (you can leave it empty)" value={until} error={hasNoDays ? undefined : errors.repeat} onChange={(day) => change({ until: day })} />
      )}
    </>
  );
}

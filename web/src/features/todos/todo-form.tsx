import {
  addDays, assigneeOptions, categoryOptions, changeTodoForm, dayIn, maxLengths, maxSteps, newTodoSchema, planTexts, priorityOptions, projectOptions, reminderOptions,
  repeatOf, repeatOptions, shortMonthText, startsOnOtherDay, todoInputOf, withProject, type ChangeTodo, type Todo, type TodoForm as Inputs,
} from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { FormEnd } from "../../components/form-end.tsx";
import { SelectField } from "../../components/select-field.tsx";
import { TextArea } from "../../components/text-area.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";
import { categoriesQuery, groupsQuery, projectsQuery } from "../plans/plans.ts";
import { useIsGuest, useProfile } from "../session/use-session.ts";
import { StepsField } from "./steps-field.tsx";
import { WeekdaysField } from "./weekdays-field.tsx";

interface TodoFormProps {
  first: Inputs;
  /** The group of a to-do that is there already. It cannot leave it. */
  groupId?: string;
  button: string;
  send: (input: ChangeTodo) => Promise<Todo>;
  onDone: () => unknown;
}

/** For a new to-do and for one that is there already. */
export function TodoForm({ first, groupId, button, send, onDone }: TodoFormProps) {
  const [inputs, setInputs] = useState(first);
  const change = (some: Partial<Inputs>) => setInputs((before) => changeTodoForm(before, some));
  const { form, errors, message, isSending } = useForm({ schema: newTodoSchema, read: () => todoInputOf(inputs), send, onDone });
  const { data: { projects = [] } = {} } = useQuery(projectsQuery);
  const isGuest = useIsGuest();
  const { data: { categories = [] } = {} } = useQuery({ ...categoriesQuery, enabled: !isGuest });
  const { data: { groups = [] } = {} } = useQuery(groupsQuery);
  const { id: myId } = useProfile();
  const project = projects.find(({ id }) => id === inputs.projectId);
  const assignees = assigneeOptions(groups.find(({ id }) => id === project?.group?.id), myId);

  return (
    <form {...form} className="flex max-w-2xl flex-col gap-5 px-1">
      <TextField
        label="What do you want to do?"
        name="title"
        maxLength={maxLengths.title}
        value={inputs.title}
        error={errors.title}
        onChange={(event) => change({ title: event.target.value })}
      />
      <WhenPart inputs={inputs} change={change} errors={errors} />
      <div className="grid gap-5 sm:grid-cols-3">
        <SelectField
          label="Priority"
          choices={priorityOptions}
          value={inputs.priority}
          onChange={(event) => change({ priority: event.target.value as Inputs["priority"] })}
        />
        <SelectField
          label="Project"
          name="projectId"
          choices={projectOptions(projects, groupId ?? (isGuest ? project?.group?.id : undefined))}
          value={inputs.projectId}
          error={errors.projectId}
          onChange={(event) => change(withProject(projects, inputs, event.target.value))}
        />
        {/* Each person has other categories, so the to-dos of a group have none. */}
        {project?.group ? (
          <SelectField
            label="Who does it?"
            name="assigneeId"
            choices={assignees}
            value={inputs.assigneeId}
            error={errors.assigneeId}
            onChange={(event) => change({ assigneeId: event.target.value })}
          />
        ) : (
          <SelectField
            label="Category"
            name="categoryId"
            choices={categoryOptions(categories)}
            value={inputs.categoryId}
            error={errors.categoryId}
            onChange={(event) => change({ categoryId: event.target.value })}
          />
        )}
      </div>
      <StepsField steps={inputs.steps} most={maxSteps} onChange={(steps) => change({ steps })} />
      <TextArea
        label="Notes"
        name="notes"
        maxLength={maxLengths.notes}
        value={inputs.notes}
        error={errors.notes}
        onChange={(event) => change({ notes: event.target.value })}
      />
      <FormEnd button={button} message={message} isSending={isSending} />
    </form>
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
    { name: "No date", day: "" },
  ];
  return (
    <>
      <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
        <TextField label="Date" name="dueDay" type="date" value={dueDay} error={errors.dueDay} onChange={(event) => change({ dueDay: event.target.value })} />
        <div role="group" aria-label="Quick dates" className="flex flex-wrap gap-2 sm:col-span-2 sm:row-start-2">
          {shortcuts.map(({ name, day }) => (
            <button
              key={name}
              type="button"
              aria-pressed={dueDay === day}
              onClick={() => change({ dueDay: day })}
              className="min-h-touch cursor-pointer rounded-full border-2 border-text px-4 text-sm font-semibold aria-pressed:bg-text aria-pressed:text-background"
            >
              {name}
            </button>
          ))}
        </div>
        {dueDay && (
          <TextField
            label="Time"
            name="dueTime"
            type="time"
            value={dueTime}
            error={errors.dueTime}
            onChange={(event) => change({ dueTime: event.target.value })}
          />
        )}
      </div>
      {dueDay && (
        <div className="grid items-start gap-5 sm:grid-cols-2">
          <RepeatPart inputs={inputs} change={change} errors={errors} />
          <SelectField
            label="Reminder"
            name="reminderMinutes"
            hint={planTexts.remindersOnPhone}
            choices={reminderOptions(dueTime)}
            value={reminder}
            error={errors.reminderMinutes}
            onChange={(event) => change({ reminder: event.target.value })}
          />
        </div>
      )}
    </>
  );
}

function RepeatPart({ inputs, change, errors }: PartProps) {
  const { dueDay, every, weekdays, until } = inputs;
  const choice = repeatOf(inputs);
  const hasNoDays = every === "week" && weekdays.length === 0;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <SelectField
        label="Repeat"
        choices={repeatOptions}
        value={every}
        hint={choice ? (shortMonthText(choice, dueDay) ?? undefined) : undefined}
        onChange={(event) => change({ every: event.target.value as Inputs["every"] })}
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
        <TextField
          label="Until (you can leave it empty)"
          name="repeat"
          type="date"
          min={dueDay}
          value={until}
          error={hasNoDays ? undefined : errors.repeat}
          onChange={(event) => change({ until: event.target.value })}
        />
      )}
    </div>
  );
}

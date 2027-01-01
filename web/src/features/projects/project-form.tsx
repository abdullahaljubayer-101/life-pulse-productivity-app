import { groupOptions, maxLengths, newProjectSchema, type NewProject, type Project } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { FormEnd } from "../../components/form-end.tsx";
import { SelectField } from "../../components/select-field.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";
import { groupsQuery } from "../plans/plans.ts";

interface ProjectFormProps {
  first?: Project;
  /** Only for a new one: the group that is chosen already, or an empty text. */
  groupId?: string;
  button: string;
  send: (input: NewProject) => Promise<Project>;
  onDone: (project: Project) => unknown;
}

/** For a new project and for one that is there already. */
export function ProjectForm({ first, groupId: firstGroupId, button, send, onDone }: ProjectFormProps) {
  const [name, setName] = useState(first?.name ?? "");
  const [deadline, setDeadline] = useState(first?.deadline ?? "");
  const [groupId, setGroupId] = useState(firstGroupId ?? "");
  const { data: { groups = [] } = {} } = useQuery(groupsQuery);
  const isNew = firstGroupId !== undefined;
  const { form, errors, message, isSending } = useForm({
    schema: newProjectSchema,
    read: () => ({ name, deadline: deadline || null, ...(isNew && { groupId: groupId || null }) }),
    send,
    onDone,
  });
  return (
    <form {...form} className="flex max-w-md flex-col gap-5 px-1">
      <TextField
        label="Name"
        name="name"
        maxLength={maxLengths.projectName}
        value={name}
        error={errors.name}
        onChange={(event) => setName(event.target.value)}
      />
      <TextField
        label="Deadline (you can leave it empty)"
        name="deadline"
        type="date"
        value={deadline}
        error={errors.deadline}
        onChange={(event) => setDeadline(event.target.value)}
      />
      {isNew && groups.length > 0 && (
        <SelectField
          label="Who can see it?"
          name="groupId"
          choices={groupOptions(groups, "Only me")}
          value={groupId}
          hint={groupId ? "Everybody in the group can change it and add to-dos." : undefined}
          error={errors.groupId}
          onChange={(event) => setGroupId(event.target.value)}
        />
      )}
      <FormEnd button={button} message={message} isSending={isSending} />
    </form>
  );
}

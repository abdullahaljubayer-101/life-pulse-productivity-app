import { maxLengths, newProjectSchema, type NewProject, type Project } from "@life-pulse/shared";
import { useState } from "react";
import { FormEnd } from "../../components/form-end.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";

interface ProjectFormProps {
  first?: Project;
  button: string;
  send: (input: NewProject) => Promise<Project>;
  onDone: (project: Project) => unknown;
}

/** For a new project and for one that is there already. */
export function ProjectForm({ first, button, send, onDone }: ProjectFormProps) {
  const [name, setName] = useState(first?.name ?? "");
  const [deadline, setDeadline] = useState(first?.deadline ?? "");
  const { form, errors, message, isSending } = useForm({
    schema: newProjectSchema,
    read: () => ({ name, deadline: deadline || null }),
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
      <FormEnd button={button} message={message} isSending={isSending} />
    </form>
  );
}

import { maxLengths, newProjectSchema, type NewProject, type Project } from "@life-pulse/shared";
import { useState } from "react";
import { View } from "react-native";
import { DateField } from "../../components/date-field.tsx";
import { FormEnd } from "../../components/form-end.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useSend } from "../../components/use-form.ts";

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
  const { errors, submit, message, isSending } = useSend({ names: ["name", "deadline"], schema: newProjectSchema, send, onDone });
  return (
    <View className="gap-5 px-1">
      <TextField label="Name" maxLength={maxLengths.projectName} value={name} error={errors.name} onChangeText={setName} />
      <DateField label="Deadline (you can leave it empty)" value={deadline} error={errors.deadline} onChange={setDeadline} />
      <FormEnd button={button} form={{ submit: () => submit({ name, deadline: deadline || null }), message, isSending }} />
    </View>
  );
}

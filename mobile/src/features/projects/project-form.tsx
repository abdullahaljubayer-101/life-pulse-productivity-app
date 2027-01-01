import { groupOptions, groupsAnswer, maxLengths, newProjectSchema, type NewProject, type Project } from "@life-pulse/shared";
import { useState } from "react";
import { View } from "react-native";
import { DateField } from "../../components/date-field.tsx";
import { FormEnd } from "../../components/form-end.tsx";
import { PickField } from "../../components/pick-field.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useSend } from "../../components/use-form.ts";
import { usePlans } from "../plans/use-plans.ts";

interface ProjectFormProps {
  first?: Project;
  /** Only for a new one: the group that is chosen already, or an empty text. */
  groupId?: string;
  button: string;
  send: (input: NewProject) => Promise<unknown>;
}

/** For a new project and for one that is there already. */
export function ProjectForm({ first, groupId: firstGroupId, button, send }: ProjectFormProps) {
  const [name, setName] = useState(first?.name ?? "");
  const [deadline, setDeadline] = useState(first?.deadline ?? "");
  const [groupId, setGroupId] = useState(firstGroupId ?? "");
  const { data: { groups = [] } = {} } = usePlans(groupsAnswer);
  const isNew = firstGroupId !== undefined;
  const { errors, submit, message, isSending } = useSend({ names: ["name", "deadline", "groupId"], schema: newProjectSchema, send });
  return (
    <View className="gap-5 px-1">
      <TextField label="Name" maxLength={maxLengths.projectName} value={name} error={errors.name} onChangeText={setName} />
      <DateField label="Deadline (you can leave it empty)" value={deadline} error={errors.deadline} onChange={setDeadline} />
      {isNew && groups.length > 0 && (
        <PickField
          label="Who can see it?"
          choices={groupOptions(groups, "Only me")}
          value={groupId}
          hint={groupId ? "Everybody in the group can change it and add to-dos." : undefined}
          error={errors.groupId}
          onChange={setGroupId}
        />
      )}
      <FormEnd
        button={button}
        form={{ submit: () => submit({ name, deadline: deadline || null, ...(isNew && { groupId: groupId || null }) }), message, isSending }}
      />
    </View>
  );
}

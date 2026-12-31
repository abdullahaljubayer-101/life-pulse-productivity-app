import {
  categorySchema, maxLengths, nothingSchema, planTexts, renameCategorySchema, type Categories, type Category, type CategoryKind,
} from "@life-pulse/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { sendToApi } from "../../../api/client.ts";
import { useAdd } from "../../../api/use-add.ts";
import { Answer } from "../../../components/answer.tsx";
import { AppText } from "../../../components/app-text.tsx";
import { Button } from "../../../components/button.tsx";
import { ErrorText } from "../../../components/error-text.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { Part } from "../../../components/part.tsx";
import { TextField } from "../../../components/text-field.tsx";
import { useSend } from "../../../components/use-form.ts";
import { categoriesQuery, useRefreshPlans } from "../../../features/plans/plans.ts";

export default function CategoriesScreen() {
  return (
    <Page header={<PageHeader title="Categories" color="quietSurface" withBack backTo="/settings" />}>
      <AppText color="quiet">{planTexts.categories}</AppText>
      <Answer question={useQuery(categoriesQuery)}>
        {(categories) => kinds.map((kind) => <KindPart key={kind.kind} {...kind} categories={kind.of(categories)} />)}
      </Answer>
    </Page>
  );
}

interface Kind {
  kind: CategoryKind;
  name: string;
  /** The name of the input, because there are three of them on this page. */
  add: string;
  of: (all: Categories) => Category[];
}
const kinds: Kind[] = [
  { kind: "todo", name: "For to-dos", add: "New category for to-dos", of: ({ categories }) => categories },
  { kind: "spending", name: "For spending", add: "New category for spending", of: ({ money }) => money.filter(({ kind }) => kind === "spending") },
  { kind: "income", name: "For income", add: "New category for income", of: ({ money }) => money.filter(({ kind }) => kind === "income") },
];

function KindPart({ kind, name, add, categories }: Kind & { categories: Category[] }) {
  const refresh = useRefreshPlans();
  const addCategory = useAdd("/categories", categorySchema);
  return (
    <Part title={name}>
      {categories.map((category) => (
        <CategoryRow key={category.id} category={category} />
      ))}
      <NameForm
        label={add}
        button="Add"
        buttonLabel={`Add a category ${name.toLowerCase()}`}
        send={(input) => addCategory({ ...input, kind })}
        onDone={() => refresh()}
      />
    </Part>
  );
}

function CategoryRow({ category: { id, name } }: { category: Category }) {
  const [isEditing, setIsEditing] = useState(false);
  const refresh = useRefreshPlans();
  const remove = useMutation({
    mutationFn: () => sendToApi("DELETE", `/categories/${id}`, nothingSchema),
    onSuccess: refresh,
  });
  if (isEditing) {
    return (
      <View className="border-b border-line pb-3">
        <NameForm
          label={`New name for ${name}`}
          first={name}
          button="Save"
          send={(input) => sendToApi("PATCH", `/categories/${id}`, categorySchema, input)}
          onDone={async () => {
            await refresh();
            setIsEditing(false);
          }}
        />
      </View>
    );
  }
  return (
    <View className="flex-row flex-wrap items-center gap-2 border-b border-line px-1 pb-3">
      <AppText weight="medium" className="min-w-24 flex-1 text-base">
        {name}
      </AppText>
      <Button title="Rename" label={`Rename ${name}`} look="quiet" onPress={() => setIsEditing(true)} />
      <Button title="Delete" label={`Delete ${name}`} look="quiet-danger" disabled={remove.isPending} onPress={() => remove.mutate()} />
      {remove.error && <ErrorText>{remove.error.message}</ErrorText>}
    </View>
  );
}

interface NameFormProps {
  label: string;
  first?: string;
  button: string;
  /** For a screen reader, because there are three buttons with the same name. */
  buttonLabel?: string;
  send: (input: { name: string }) => Promise<Category>;
  onDone: () => unknown;
}

function NameForm({ label, first = "", button, buttonLabel, send, onDone }: NameFormProps) {
  const [name, setName] = useState(first);
  const { errors, submit, message, isSending } = useSend({
    names: ["name"],
    schema: renameCategorySchema,
    send,
    onDone: async () => {
      await onDone();
      setName(first);
    },
  });
  return (
    <View className="gap-3 pt-1">
      <TextField label={label} maxLength={maxLengths.categoryName} value={name} error={errors.name} onChangeText={setName} />
      {message && <ErrorText>{message}</ErrorText>}
      <Button title={button} label={buttonLabel} disabled={isSending} onPress={() => submit({ name })} className="self-start" />
    </View>
  );
}

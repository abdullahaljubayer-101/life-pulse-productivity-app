import { categorySchema, maxLengths, newCategorySchema, nothingSchema, planTexts, type Category } from "@life-pulse/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { sendToApi } from "../../../api/client.ts";
import { Answer } from "../../../components/answer.tsx";
import { AppText } from "../../../components/app-text.tsx";
import { Button } from "../../../components/button.tsx";
import { ErrorText } from "../../../components/error-text.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { TextField } from "../../../components/text-field.tsx";
import { useSend } from "../../../components/use-form.ts";
import { categoriesQuery, useRefreshPlans } from "../../../features/plans/plans.ts";

export default function CategoriesScreen() {
  const refresh = useRefreshPlans();
  return (
    <Page header={<PageHeader title="Categories" color="quietSurface" withBack backTo="/settings" about={planTexts.categories} />}>
      <Answer question={useQuery(categoriesQuery)}>
        {({ categories }) => categories.map((category) => <CategoryRow key={category.id} category={category} />)}
      </Answer>
      <NameForm
        label="New category"
        button="Add"
        send={(input) => sendToApi("POST", "/categories", categorySchema, input)}
        onDone={() => refresh()}
      />
    </Page>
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
  send: (input: { name: string }) => Promise<Category>;
  onDone: () => unknown;
}

function NameForm({ label, first = "", button, send, onDone }: NameFormProps) {
  const [name, setName] = useState(first);
  const { errors, submit, message, isSending } = useSend({
    names: ["name"],
    schema: newCategorySchema,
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
      <Button title={button} disabled={isSending} onPress={() => submit({ name })} className="self-start" />
    </View>
  );
}

import { categorySchema, maxLengths, newCategorySchema, nothingSchema, planTexts, type Category } from "@life-pulse/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { sendToApi } from "../../api/client.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";
import { categoriesQuery, useRefreshPlans } from "../plans/plans.ts";

export function CategoriesPage() {
  usePageTitle("Categories");
  const refresh = useRefreshPlans();
  return (
    <>
      <PageHeader title="Categories" color="quietSurface" back={{ to: "/settings", name: "Settings" }}>
        <p>{planTexts.categories}</p>
      </PageHeader>
      <div className="flex max-w-md flex-col gap-6 px-1">
        <Answer question={useQuery(categoriesQuery)}>
          {({ categories }) => (
            <ul>
              {categories.map((category) => (
                <CategoryRow key={category.id} category={category} />
              ))}
            </ul>
          )}
        </Answer>
        <NameForm
          label="New category"
          button="Add"
          send={(input) => sendToApi("POST", "/categories", categorySchema, input)}
          onDone={() => refresh()}
        />
      </div>
    </>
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
      <li className="border-b border-line py-3">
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
      </li>
    );
  }
  return (
    <li className="flex flex-wrap items-center gap-2 border-b border-line py-2">
      <span className="min-w-0 grow font-medium wrap-anywhere">{name}</span>
      <Button look="quiet" aria-label={`Rename ${name}`} onClick={() => setIsEditing(true)}>
        Rename
      </Button>
      <Button look="quiet-danger" aria-label={`Delete ${name}`} disabled={remove.isPending} onClick={() => remove.mutate()}>
        Delete
      </Button>
      {remove.error && <ErrorText>{remove.error.message}</ErrorText>}
    </li>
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
  const { form, errors, message, isSending } = useForm({
    schema: newCategorySchema,
    read: () => ({ name }),
    send,
    onDone: async () => {
      await onDone();
      setName(first);
    },
  });
  return (
    <form {...form} className="flex flex-col gap-3">
      <TextField
        label={label}
        name="name"
        maxLength={maxLengths.categoryName}
        value={name}
        error={errors.name}
        onChange={(event) => setName(event.target.value)}
      />
      {message && <ErrorText>{message}</ErrorText>}
      <Button type="submit" className="self-start" disabled={isSending}>
        {button}
      </Button>
    </form>
  );
}

import {
  categorySchema, maxLengths, nothingSchema, planTexts, renameCategorySchema, type Categories, type Category, type CategoryKind,
} from "@life-pulse/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { sendToApi } from "../../api/client.ts";
import { useAdd } from "../../api/use-add.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { Button } from "../../components/button.tsx";
import { ErrorText } from "../../components/error-text.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { Part } from "../../components/part.tsx";
import { TextField } from "../../components/text-field.tsx";
import { useForm } from "../../components/use-form.ts";
import { categoriesQuery, useRefreshPlans } from "../plans/plans.ts";

export function CategoriesPage() {
  usePageTitle("Categories");
  return (
    <>
      <PageHeader title="Categories" color="quietSurface" back={{ to: "/settings", name: "Settings" }}>
        <p>{planTexts.categories}</p>
      </PageHeader>
      <Answer question={useQuery(categoriesQuery)}>
        {(categories) => (
          <div className="grid items-start gap-10 px-1 lg:grid-cols-3">
            {kinds.map((kind) => (
              <KindPart key={kind.name} {...kind} categories={kind.of(categories)} />
            ))}
          </div>
        )}
      </Answer>
    </>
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
      <ul className="-mt-3 empty:hidden">
        {categories.map((category) => (
          <CategoryRow key={category.id} category={category} />
        ))}
      </ul>
      <NameForm
        label={add}
        button="Add"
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
    schema: renameCategorySchema,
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

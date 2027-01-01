import {
  changedParts, groupTexts, planTexts, todoAnswer, todoFormOf, todoInputOf, type ChangeTodo, type Todo,
} from "@life-pulse/shared";
import { useMutation } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { Check, RotateCcw } from "lucide-react-native";
import { useState } from "react";
import { Answer } from "../../../components/answer.tsx";
import { AppText } from "../../../components/app-text.tsx";
import { AskFirst } from "../../../components/ask-first.tsx";
import { Button } from "../../../components/button.tsx";
import { PageHeader } from "../../../components/page-header.tsx";
import { Page } from "../../../components/page.tsx";
import { useLeavePage } from "../../../features/plans/use-leave-page.ts";
import { change, usePlan, useTick } from "../../../features/plans/use-plans.ts";
import { TodoForm } from "../../../features/todos/todo-form.tsx";

export default function TodoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const question = usePlan("to-do", todoAnswer, id);
  const todo = question.data?.todos[0];
  return (
    <Page header={todo ? <TodoHeader todo={todo} /> : <PageHeader title="To-do" color="todos" withBack backTo="/todos" />}>
      <Answer question={question}>{({ todos: [loaded] }) => loaded && <OneTodo key={loaded.id} todo={loaded} />}</Answer>
    </Page>
  );
}

function TodoHeader({ todo: { id, title, completedAt, repeat } }: { todo: Todo }) {
  const tick = useTick(id);
  const isDone = completedAt !== null;
  return (
    <PageHeader title={title} color="todos" withBack backTo="/todos" about={repeat && !isDone ? planTexts.comingBack : undefined}>
      <Button
        title={isDone ? "Not done yet" : "Mark as done"}
        icon={isDone ? RotateCcw : Check}
        look={isDone ? "block-outline" : "block-primary"}
        onPress={() => tick.todo(!isDone)}
        className="self-start"
      />
    </PageHeader>
  );
}

function OneTodo({ todo }: { todo: Todo }) {
  const { id, completedAt, repeat, group, canDelete } = todo;
  const leave = useLeavePage("/todos");
  // The to-do can change while the page is open. The inputs stay as they were when it was opened.
  const [first] = useState(() => todoFormOf(todo));

  const save = async (input: ChangeTodo) => {
    const parts = changedParts(todoInputOf(first), input);
    if (Object.keys(parts).length > 0) await change("todo.change", id, parts);
    leave();
  };
  const remove = useMutation({ mutationFn: () => change("todo.remove", id, {}), onSuccess: leave });

  return (
    <>
      <TodoForm first={first} groupId={group?.id} button="Save" send={save} />
      {canDelete ? (
        <AskFirst
          button="Delete the to-do"
          question={<AppText>{`Do you want to delete it?${repeat && !completedAt ? ` ${planTexts.deleteRepeating}` : ""}`}</AppText>}
          confirm="Delete"
          isSending={remove.isPending || remove.isSuccess}
          error={remove.error}
          onConfirm={() => remove.mutate()}
        />
      ) : (
        <AppText color="quiet">{groupTexts.onlyAdderDeletes}</AppText>
      )}
    </>
  );
}

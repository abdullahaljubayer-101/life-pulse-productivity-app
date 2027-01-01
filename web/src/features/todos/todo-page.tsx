import { changedParts, groupTexts, nothingSchema, planTexts, todoFormOf, todoInputOf, todoSchema, type ChangeTodo, type Todo } from "@life-pulse/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, RotateCcw } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { sendToApi } from "../../api/client.ts";
import { usePageTitle } from "../../app/use-page-title.ts";
import { Answer } from "../../components/answer.tsx";
import { AskFirst } from "../../components/ask-first.tsx";
import { Button } from "../../components/button.tsx";
import { PageHeader } from "../../components/page-header.tsx";
import { todoQuery, useRefreshPlans } from "../plans/plans.ts";
import { useBack } from "../plans/use-back.ts";
import { useTick, usePlans } from "../plans/use-plans.ts";
import { TodoForm } from "./todo-form.tsx";

export function TodoPage() {
  const { id = "" } = useParams();
  usePageTitle("To-do");
  const question = usePlans(todoQuery(id));
  return <Answer question={question}>{({ todos: [todo] }) => todo && <OneTodo key={todo.id} todo={todo} />}</Answer>;
}

function OneTodo({ todo }: { todo: Todo }) {
  const { id, title, completedAt, repeat, project, group, canDelete } = todo;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const refresh = useRefreshPlans();
  const tick = useTick(id);
  const isDone = completedAt !== null;

  const back = useBack(group && project ? { to: `/projects/${project.id}`, name: project.name } : { to: "/todos", name: "To-dos" });
  // The to-do can change while the page is open. The inputs stay as they were when it was opened.
  const [first] = useState(() => todoFormOf(todo));
  const save = (input: ChangeTodo) => {
    const change = changedParts(todoInputOf(first), input);
    return Object.keys(change).length > 0 ? sendToApi("PATCH", `/todos/${id}`, todoSchema, change) : Promise.resolve(todo);
  };

  const leave = async () => {
    await refresh();
    await navigate(back.to, { replace: true });
  };
  const remove = useMutation({
    mutationFn: () => sendToApi("DELETE", `/todos/${id}`, nothingSchema),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey: todoQuery(id).queryKey });
      await leave();
    },
  });

  return (
    <>
      <PageHeader title={title} color="todos" back={back}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button look={isDone ? "block-outline" : "block-primary"} onClick={() => tick.todo(!isDone)}>
            {isDone ? <RotateCcw aria-hidden size={18} /> : <Check aria-hidden size={18} />}
            {isDone ? "Not done yet" : "Mark as done"}
          </Button>
          {repeat && !isDone && <p>{planTexts.comingBack}</p>}
          <p role="status" className="sr-only">
            {isDone && "Done"}
          </p>
        </div>
      </PageHeader>
      <TodoForm first={first} groupId={group?.id} button="Save" send={save} onDone={leave} />
      <div className="flex max-w-2xl flex-col border-t border-line px-1 pt-5">
        {!canDelete && <p className="text-quiet-text">{groupTexts.onlyAdderDeletes}</p>}
        {canDelete && <AskFirst
          button="Delete the to-do"
          question={<p>Do you want to delete it? {repeat && !isDone && planTexts.deleteRepeating}</p>}
          confirm="Delete"
          isSending={remove.isPending || remove.isSuccess}
          error={remove.error}
          onConfirm={() => remove.mutate()}
        />}
      </div>
    </>
  );
}

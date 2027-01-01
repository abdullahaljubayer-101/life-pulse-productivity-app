import { chatTexts, projectOrder } from "@life-pulse/shared";
import { useQueries, useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { Loading } from "../../components/loading.tsx";
import { projectQuery, projectsQuery } from "../plans/plans.ts";

/** The open to-dos of the group, to show one of them in the chat. */
export function TodoPicker({ groupId, onPick, onClose }: { groupId: string; onPick: (todoId: string) => void; onClose: () => void }) {
  const { data } = useQuery(projectsQuery);
  const projects = (data?.projects ?? []).filter(({ group, finishedAt }) => group?.id === groupId && !finishedAt).toSorted(projectOrder);
  const pages = useQueries({ queries: projects.map(({ id }) => projectQuery(id)) });
  const isLoading = !data || pages.some(({ isPending }) => isPending);
  const todos = pages.flatMap((page) => (page.data?.todos ?? []).filter(({ completedAt }) => completedAt === null));
  return (
    <section aria-label="Send a to-do" className="flex max-h-64 flex-col gap-1 overflow-y-auto rounded-block bg-quiet-surface p-4 pt-2">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Send a to-do</h2>
        <button type="button" aria-label="Close the to-dos" onClick={onClose} className="-mr-2 flex size-11 cursor-pointer items-center justify-center rounded-full">
          <X aria-hidden size={20} />
        </button>
      </div>
      {isLoading ? (
        <Loading text="Loading the to-dos" />
      ) : todos.length === 0 ? (
        <p className="text-quiet-text">{chatTexts.noTodos}</p>
      ) : (
        <ul>
          {todos.map(({ id, title, project, assignee }) => (
            <li key={id} className="border-b border-line last:border-0">
              <button type="button" onClick={() => onPick(id)} className="flex min-h-11 w-full cursor-pointer flex-col justify-center py-1.5 text-left wrap-anywhere">
                <span className="font-medium">{title}</span>
                <span className="text-sm text-quiet-text">{[project?.name, assignee?.name].filter(Boolean).join(", ")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

import { skipToken, useMutation, useMutationState, useQuery, useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";

// The one way for everything that shows at once and is saved a moment later, like a theme or a to-do that is ticked off.
//
// The cache only holds what the API has said. A page shows that, with all changes on top that are still on their way.
// So nothing has to be put back when a change fails: it is no longer on its way, and the others are not touched.
//
// - Changes of the same thing are sent one after the other, so the last tap wins also on the server.
// - An answer of a list that was asked for before a change is thrown away, because it can be older than the change.

const root = "quick-change";
const problemKey = ["problem"];

interface QuickChangeOptions<Change, Answer> {
  /** What is changed, like "profile" or "todo". */
  kind: string;
  /** Which one of them. */
  id: string;
  send: (change: Change) => Promise<Answer>;
  /** Writes what the API has saved into the cache. */
  keep: (answer: Answer, change: Change) => void;
  /** The questions to the API whose answers hold this thing. */
  reads: QueryKey[];
  /** Asks them again when no other change is on its way, for answers that depend on more than this one thing. */
  readAgain?: boolean;
}

interface Count {
  onTheirWay: number;
  hasToRead: boolean;
}
const counts = new WeakMap<QueryClient, Map<string, Count>>();

/**
 * Counted here and not asked from TanStack: two answers can come at the same moment, and then each of them would still
 * see the other one on its way, and nobody would read again.
 */
function countOf(queryClient: QueryClient, kind: string): Count {
  const kinds = counts.get(queryClient) ?? new Map<string, Count>();
  counts.set(queryClient, kinds);
  const count = kinds.get(kind) ?? { onTheirWay: 0, hasToRead: false };
  kinds.set(kind, count);
  return count;
}

export function useQuickChange<Change, Answer>({ kind, id, send, keep, reads, readAgain = false }: QuickChangeOptions<Change, Answer>) {
  const queryClient = useQueryClient();
  const count = countOf(queryClient, kind);
  const throwAwayOldAnswers = () => Promise.all(reads.map((queryKey) => queryClient.cancelQueries({ queryKey })));

  return useMutation({
    mutationKey: [root, kind, id],
    scope: { id: `${kind} ${id}` },
    mutationFn: send,
    onMutate: () => {
      count.onTheirWay += 1;
      if (count.onTheirWay === 1) showProblem(queryClient, null);
      return throwAwayOldAnswers();
    },
    onSuccess: async (answer, change) => {
      await throwAwayOldAnswers();
      keep(answer, change);
    },
    onError: (error) => showProblem(queryClient, error.message),
    onSettled: (_answer, error) => {
      count.onTheirWay -= 1;
      // After a problem, nobody knows if the API has saved it. It can have answered too late.
      if (error || readAgain) count.hasToRead = true;
      if (!count.hasToRead || count.onTheirWay > 0) return;
      count.hasToRead = false;
      for (const queryKey of reads) void queryClient.invalidateQueries({ queryKey });
    },
  });
}

export interface PendingChange<Change> {
  id: string;
  change: Change;
}

/** The changes of this kind that are on their way, the oldest first. */
export function usePendingChanges<Change>(kind: string): PendingChange<Change>[] {
  return useMutationState({
    filters: { mutationKey: [root, kind], status: "pending" },
    select: ({ options, state }) => ({ id: options.mutationKey![2] as string, change: state.variables as Change }),
  });
}

/** What could not be saved. It belongs to no page, because somebody can be on another one when the answer comes. */
export function useProblem() {
  const queryClient = useQueryClient();
  const { data } = useQuery<string | null>({ queryKey: problemKey, queryFn: skipToken, initialData: null });
  return { problem: data, close: () => showProblem(queryClient, null) };
}

function showProblem(queryClient: QueryClient, message: string | null): void {
  queryClient.setQueryData<string | null>(problemKey, message);
}

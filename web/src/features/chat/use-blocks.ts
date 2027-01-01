import { blocksSchema, type Blocked } from "@life-pulse/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { sendToApi } from "../../api/client.ts";
import { chatsQuery } from "../plans/plans.ts";

/** Blocks somebody, or takes it back. All pages know it at once, and the numbers of new messages come after it. */
export function useBlocking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ person: { id }, isBlocked }: { person: Blocked; isBlocked: boolean }) => sendToApi(isBlocked ? "PUT" : "DELETE", `/blocks/${id}`, blocksSchema),
    onSuccess: ({ blocked }) => {
      queryClient.setQueryData(chatsQuery.queryKey, (answer) => answer && { ...answer, blocked });
      void queryClient.invalidateQueries(chatsQuery);
    },
  });
}

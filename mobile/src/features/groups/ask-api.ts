import { groupPageSchema } from "@life-pulse/shared";
import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { getFromApi } from "../../api/client.ts";
import { phone } from "../offline/phone.ts";

/**
 * Who is in a group, its link, and which projects it can see are changed only with internet. The API has to know first
 * what was done on this phone, and the phone then asks what is new. So the next page has all of it.
 */
export async function askApi<Answer>(ask: () => Promise<Answer>): Promise<Answer> {
  const loop = phone.open?.loop;
  await loop?.now();
  const answer = await ask();
  // It is done. If only this part does not work, the phone asks again by itself.
  await loop?.now().catch(() => undefined);
  return answer;
}

export const groupPageQuery = (id: string) => queryOptions({ queryKey: ["group", id], queryFn: () => getFromApi(`/groups/${id}`, groupPageSchema) });

interface ChangeOptions<Answer> {
  ask: () => Promise<Answer>;
  onDone?: (answer: Answer) => unknown;
}
/** For a button that changes a group. What the page has asked about this group is asked again. */
export function useGroupChange<Answer>(id: string, { ask, onDone }: ChangeOptions<Answer>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => askApi(ask),
    onSuccess: async (answer) => {
      await queryClient.invalidateQueries({ queryKey: groupPageQuery(id).queryKey });
      await onDone?.(answer);
    },
  });
}


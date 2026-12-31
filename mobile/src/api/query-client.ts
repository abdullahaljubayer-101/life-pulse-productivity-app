import { ApiError, isWorthAnotherTry } from "@life-pulse/shared";
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { endSession } from "../features/session/session.ts";

/** Whichever request hears first that the session is over, the whole app knows it at once. */
export function createQueryClient(): QueryClient {
  const onError = (error: Error) => {
    if (error instanceof ApiError && error.code === "not_signed_in") void endSession(queryClient);
  };
  const queryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: { queries: { retry: isWorthAnotherTry, staleTime: 30_000 } },
  });
  return queryClient;
}

import { healthSchema } from "@life-pulse/shared";
import { useQuery } from "@tanstack/react-query";
import { getFromApi } from "../../api/client.ts";

/** Asks whether the API and its database answer. */
export function useServer() {
  return useQuery({ queryKey: ["health"], queryFn: () => getFromApi("/health", healthSchema) });
}

import { samplesSchema } from "@life-pulse/shared";
import { queryOptions } from "@tanstack/react-query";
import { getFromApi } from "../../api/client.ts";
import { phone } from "../offline/phone.ts";

/** How many samples there are, and how many of them were changed. Only the API knows that, after it has heard of every change. */
export const samplesQuery = queryOptions({
  queryKey: ["samples"],
  queryFn: async () => {
    await phone.open?.loop.now();
    return getFromApi("/me/sample-data", samplesSchema);
  },
  staleTime: 0,
});

import { CircleCheck } from "lucide-react";
import { Block } from "../../components/block.tsx";
import { Button } from "../../components/button.tsx";
import { Loading } from "../../components/loading.tsx";
import { useServer } from "./use-server.ts";

/** Shows at once that something is going on, because the API needs up to 3 seconds when it has to start first. */
export function ServerBlock() {
  const { data, error, isFetching, refetch } = useServer();

  return (
    <Block color="quietSurface" className="flex min-h-24 flex-wrap items-center gap-4">
      {isFetching ? (
        <Loading text="Waking up the server. This can take a few seconds." />
      ) : error ? (
        <>
          <p role="alert" className="min-w-52 grow basis-0">
            {error.message}
          </p>
          <Button onClick={() => void refetch()}>Try again</Button>
        </>
      ) : (
        <p role="status" className="flex items-center gap-4">
          <CircleCheck aria-hidden className="shrink-0" />
          {data?.database === "memory" ? "The server is ready. It keeps its data only in memory." : "The server is ready."}
        </p>
      )}
    </Block>
  );
}

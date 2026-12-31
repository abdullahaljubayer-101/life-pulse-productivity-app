import { CloudOff } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./button.tsx";
import { Loading } from "./loading.tsx";
import { StateMessage } from "./state-message.tsx";

interface AnswerProps<Data> {
  /** The question to the API, from `useQuery` or `usePlans`. */
  question: { data: Data | undefined; error: Error | null; isFetching: boolean; refetch: () => unknown };
  children: (data: Data) => ReactNode;
}

/** Shows an answer of the API, and until then that it is loading or did not come. What was loaded before stays. */
export function Answer<Data>({ question: { data, error, isFetching, refetch }, children }: AnswerProps<Data>) {
  if (data !== undefined) return children(data);
  if (isFetching || !error) {
    return (
      <div className="px-1 py-6">
        <Loading text="Loading" />
      </div>
    );
  }
  return (
    <StateMessage icon={CloudOff} title="This could not be loaded" text={error.message} isNews>
      <Button onClick={() => void refetch()}>Try again</Button>
    </StateMessage>
  );
}

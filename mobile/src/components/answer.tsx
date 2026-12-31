import { CloudOff } from "lucide-react-native";
import type { ReactNode } from "react";
import { View } from "react-native";
import { Button } from "./button.tsx";
import { Loading } from "./loading.tsx";
import { StateMessage } from "./state-message.tsx";

interface AnswerProps<Data> {
  /** The question to the API, from `useQuery` or `useTodos`. */
  question: { data: Data | undefined; error: Error | null; isFetching: boolean; refetch: () => unknown };
  children: (data: Data) => ReactNode;
}

/** Shows an answer of the API, and until then that it is loading or did not come. What was loaded before stays. */
export function Answer<Data>({ question: { data, error, isFetching, refetch }, children }: AnswerProps<Data>) {
  if (data !== undefined) return children(data);
  if (isFetching || !error) {
    return (
      <View className="px-1 py-6">
        <Loading text="Loading" />
      </View>
    );
  }
  return (
    <StateMessage icon={CloudOff} title="This could not be loaded" text={error.message}>
      <Button title="Try again" onPress={() => void refetch()} />
    </StateMessage>
  );
}

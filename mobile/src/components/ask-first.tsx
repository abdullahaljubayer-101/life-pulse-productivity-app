import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { Button } from "./button.tsx";
import { ErrorText } from "./error-text.tsx";

interface AskFirstProps {
  /** The quiet button that is always there, like "Delete the to-do". */
  button: string;
  /** What happens then. */
  question: ReactNode;
  /** The red button that really does it. */
  confirm: string;
  isSending: boolean;
  error: Error | null;
  onConfirm: () => void;
}

/** For something that nobody can undo: the first tap only asks. */
export function AskFirst({ button, question, confirm, isSending, error, onConfirm }: AskFirstProps) {
  const [isAsking, setIsAsking] = useState(false);
  if (!isAsking) return <Button title={button} look="quiet-danger" onPress={() => setIsAsking(true)} className="self-start" />;
  return (
    <View className="gap-4 rounded-block bg-quiet-surface p-5">
      {question}
      {error && <ErrorText>{error.message}</ErrorText>}
      <View className="flex-row flex-wrap gap-2.5">
        <Button title={isSending ? "One moment" : confirm} look="danger" disabled={isSending} onPress={onConfirm} />
        <Button title="Go back" look="outline" disabled={isSending} onPress={() => setIsAsking(false)} />
      </View>
    </View>
  );
}

import { useState, type ReactNode } from "react";
import { Button } from "./button.tsx";
import { ErrorText } from "./error-text.tsx";

interface AskFirstProps {
  /** The quiet button that is always there, like "Delete". */
  button: string;
  /** What happens then. */
  question: ReactNode;
  /** The red button that really does it. */
  confirm: string;
  isSending: boolean;
  error: Error | null;
  onConfirm: () => void;
}

/** For something that nobody can undo: the first press only asks. */
export function AskFirst({ button, question, confirm, isSending, error, onConfirm }: AskFirstProps) {
  const [isAsking, setIsAsking] = useState(false);
  if (!isAsking) {
    return (
      <Button look="quiet-danger" className="self-start" onClick={() => setIsAsking(true)}>
        {button}
      </Button>
    );
  }
  return (
    <div role="group" aria-label={button} className="flex flex-col gap-4 rounded-block bg-quiet-surface p-5">
      {question}
      {error && <ErrorText>{error.message}</ErrorText>}
      <div className="flex flex-wrap gap-2.5">
        <Button autoFocus look="danger" disabled={isSending} aria-busy={isSending} onClick={onConfirm}>
          {isSending ? "One moment" : confirm}
        </Button>
        <Button look="outline" disabled={isSending} onClick={() => setIsAsking(false)}>
          Go back
        </Button>
      </div>
    </div>
  );
}

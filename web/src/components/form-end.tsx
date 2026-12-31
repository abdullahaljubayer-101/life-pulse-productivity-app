import type { ButtonLook } from "./button-look.ts";
import { Button } from "./button.tsx";
import { ErrorText } from "./error-text.tsx";

interface FormEndProps {
  button: string;
  look?: ButtonLook;
  message: string | null;
  isSending: boolean;
}

/** The last part of every form: what went wrong, and the button. */
export function FormEnd({ button, look, message, isSending }: FormEndProps) {
  return (
    <>
      {message && <ErrorText>{message}</ErrorText>}
      <Button type="submit" look={look} className="min-h-14 text-lg" aria-busy={isSending} disabled={isSending}>
        {isSending ? "One moment" : button}
      </Button>
    </>
  );
}

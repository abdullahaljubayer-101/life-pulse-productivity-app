import { Button, type ButtonLook } from "./button.tsx";
import { ErrorText } from "./error-text.tsx";

interface FormEndProps {
  button: string;
  look?: ButtonLook;
  form: { submit: () => void; message: string | null; isSending: boolean };
}

/** The last part of every form: what went wrong, and the button. */
export function FormEnd({ button, look, form: { submit, message, isSending } }: FormEndProps) {
  return (
    <>
      {message && <ErrorText>{message}</ErrorText>}
      <Button title={isSending ? "One moment" : button} look={look} disabled={isSending} onPress={submit} className="min-h-14" />
    </>
  );
}

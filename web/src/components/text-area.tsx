import type { TextareaHTMLAttributes } from "react";
import { Field, type FieldTexts } from "./field.tsx";

type TextAreaProps = FieldTexts & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id">;

/** For a text with more than one line. It grows with the text where the browser can do that. */
export function TextArea({ label, hint, error, className, ...props }: TextAreaProps) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(names) => (
        <textarea
          {...props}
          {...names}
          rows={3}
          className="field-sizing-content min-h-24 w-full rounded-block border-2 border-quiet-text bg-background px-5 py-3 placeholder:text-quiet-text aria-invalid:border-error"
        />
      )}
    </Field>
  );
}

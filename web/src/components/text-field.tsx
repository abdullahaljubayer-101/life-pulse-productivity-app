import type { InputHTMLAttributes } from "react";
import { Field, type FieldTexts } from "./field.tsx";

type TextFieldProps = FieldTexts & Omit<InputHTMLAttributes<HTMLInputElement>, "id">;

export function TextField({ label, hint, error, className, ...props }: TextFieldProps) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(names) => (
        <input
          {...props}
          {...names}
          className="min-h-12 w-full min-w-0 rounded-full border-2 border-quiet-text bg-background px-5 placeholder:text-quiet-text aria-invalid:border-error"
        />
      )}
    </Field>
  );
}

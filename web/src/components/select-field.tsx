import type { SelectHTMLAttributes } from "react";
import { Field, type FieldTexts } from "./field.tsx";

interface SelectFieldProps extends FieldTexts, Omit<SelectHTMLAttributes<HTMLSelectElement>, "id" | "className"> {
  choices: { value: string; name: string }[];
}

/** The list of the browser itself, because it works best with a thumb, a keyboard and a screen reader. */
export function SelectField({ label, hint, error, className, choices, ...props }: SelectFieldProps) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(names) => (
        <select
          {...props}
          {...names}
          className="min-h-12 w-full rounded-full border-2 border-quiet-text bg-background px-4 aria-invalid:border-error"
        >
          {choices.map(({ value, name }) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

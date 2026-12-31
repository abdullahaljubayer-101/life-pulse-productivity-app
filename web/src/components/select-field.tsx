import { useId, type SelectHTMLAttributes } from "react";

interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "id"> {
  label: string;
  hint?: string;
  choices: { value: string; name: string }[];
}

/** The list of the browser itself, because it works best with a thumb, a keyboard and a screen reader. */
export function SelectField({ label, hint, choices, ...props }: SelectFieldProps) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <select
        {...props}
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="min-h-12 w-full rounded-full border-2 border-quiet-text bg-background px-4"
      >
        {choices.map(({ value, name }) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
      {hint && (
        <p id={`${id}-hint`} className="px-5 text-sm text-quiet-text">
          {hint}
        </p>
      )}
    </div>
  );
}

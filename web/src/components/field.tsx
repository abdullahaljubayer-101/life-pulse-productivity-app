import { useId, type ReactNode } from "react";

/** What every input shows around itself. */
export interface FieldTexts {
  label: string;
  hint?: string;
  error?: string;
  className?: string;
}

/** Belongs on the input, so that the hint and the error are read out together with its name. */
interface InputNames {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
}

/** An input with its name always visible. */
export function Field({ label, hint, error, className = "", children }: FieldTexts & { children: (names: InputNames) => ReactNode }) {
  const id = useId();
  const about = error ?? hint;
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      {children({ id, "aria-invalid": error !== undefined, "aria-describedby": about ? `${id}-about` : undefined })}
      {about && (
        <p id={`${id}-about`} className={`px-5 text-sm ${error ? "text-error" : "text-quiet-text"}`}>
          {about}
        </p>
      )}
    </div>
  );
}

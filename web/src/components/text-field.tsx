import { useId, type InputHTMLAttributes } from "react";

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  label: string;
  hint?: string;
  error?: string;
}

/** An input with its name always visible. The hint and the error are read out together with the name. */
export function TextField({ label, hint, error, className = "", ...props }: TextFieldProps) {
  const id = useId();
  const about = error ?? hint;
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <input
        {...props}
        id={id}
        aria-invalid={error !== undefined}
        aria-describedby={about ? `${id}-about` : undefined}
        className="min-h-12 w-full rounded-full border-2 border-quiet-text bg-background px-5 placeholder:text-quiet-text aria-invalid:border-error"
      />
      {about && (
        <p id={`${id}-about`} className={`px-5 text-sm ${error ? "text-error" : "text-quiet-text"}`}>
          {about}
        </p>
      )}
    </div>
  );
}

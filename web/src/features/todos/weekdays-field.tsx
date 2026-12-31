import { weekdayNames } from "@life-pulse/shared";
import { ErrorText } from "../../components/error-text.tsx";

interface WeekdaysFieldProps {
  /** 1 is Monday and 7 is Sunday. */
  value: number[];
  hint?: string;
  error?: string;
  onChange: (days: number[]) => void;
}

export function WeekdaysField({ value, hint, error, onChange }: WeekdaysFieldProps) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 font-medium">On these days</legend>
      <div className="flex flex-wrap gap-1">
        {weekdayNames.map((name, index) => {
          const day = index + 1;
          return (
            <label key={name} className="cursor-pointer">
              <input
                type="checkbox"
                aria-label={name}
                checked={value.includes(day)}
                onChange={(event) => onChange(event.target.checked ? [...value, day] : value.filter((one) => one !== day))}
                className="peer sr-only"
              />
              <span className="flex size-11 items-center justify-center rounded-full border-2 border-text text-sm font-semibold outline-offset-2 peer-checked:bg-text peer-checked:text-background peer-focus-visible:outline-3">
                {name.slice(0, 2)}
              </span>
            </label>
          );
        })}
      </div>
      {error && <ErrorText>{error}</ErrorText>}
      {hint && <p className="px-1 pt-1.5 text-sm text-quiet-text">{hint}</p>}
    </fieldset>
  );
}

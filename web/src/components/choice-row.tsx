import { useId } from "react";

interface ChoiceRowProps<Value extends string> {
  label: string;
  choices: { value: Value; name: string }[];
  value: Value;
  onChange: (value: Value) => void;
}

/** A few choices next to each other, and one of them is on. */
export function ChoiceRow<Value extends string>({ label, choices, value, onChange }: ChoiceRowProps<Value>) {
  const id = useId();
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="mb-1.5 font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {choices.map((choice) => (
          <label key={choice.value} className="cursor-pointer">
            <input
              type="radio"
              name={id}
              checked={choice.value === value}
              onChange={() => onChange(choice.value)}
              className="peer sr-only"
            />
            <span className="flex min-h-touch items-center rounded-full border-2 border-text px-5 font-semibold outline-offset-2 peer-checked:bg-text peer-checked:text-background peer-focus-visible:outline-3">
              {choice.name}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

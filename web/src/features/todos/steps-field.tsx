import { maxLengths, newStep, type TodoForm } from "@life-pulse/shared";
import { Plus, X } from "lucide-react";
import { useRef } from "react";
import { Button } from "../../components/button.tsx";

type Steps = TodoForm["steps"];

interface StepsFieldProps {
  steps: Steps;
  most: number;
  onChange: (steps: Steps) => void;
}

/** Small steps of one to-do. Enter in a step starts the next one. */
export function StepsField({ steps, most, onChange }: StepsFieldProps) {
  const list = useRef<HTMLUListElement>(null);
  const isFull = steps.length >= most;

  const addAfter = (place: number) => {
    if (isFull) return;
    onChange(steps.toSpliced(place + 1, 0, newStep()));
    // The new input is there a moment later.
    requestAnimationFrame(() => list.current?.querySelectorAll("input")[place + 1]?.focus());
  };

  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-1.5 font-medium">Steps</legend>
      <ul ref={list} className="flex flex-col gap-2 empty:hidden">
        {steps.map(({ key, title }, place) => (
          <li key={key} className="flex items-center gap-1">
            <input
              name="steps"
              aria-label={`Step ${place + 1}`}
              maxLength={maxLengths.stepTitle}
              value={title}
              onChange={(event) => onChange(steps.map((step) => (step.key === key ? { ...step, title: event.target.value } : step)))}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                event.preventDefault();
                addAfter(place);
              }}
              className="min-h-12 min-w-0 grow rounded-full border-2 border-quiet-text bg-background px-5"
            />
            <button
              type="button"
              aria-label={`Remove step ${place + 1}`}
              onClick={() => onChange(steps.filter((step) => step.key !== key))}
              className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-quiet-surface"
            >
              <X aria-hidden size={20} />
            </button>
          </li>
        ))}
      </ul>
      <Button look="quiet" className="self-start" disabled={isFull} onClick={() => addAfter(steps.length - 1)}>
        <Plus aria-hidden size={18} />
        Add a step
      </Button>
    </fieldset>
  );
}

import { X } from "lucide-react";
import { useProblem } from "../api/quick-changes.ts";

/** Says that a quick change was not saved, on whatever page somebody is by then. */
export function ProblemBar() {
  const { problem, close } = useProblem();
  if (!problem) return null;
  return (
    <div className="fixed inset-x-4 bottom-26 z-20 mx-auto flex max-w-lg items-center gap-2 rounded-block bg-error py-2 pr-2 pl-5 text-background shadow-lg md:bottom-6">
      <p role="alert" className="min-w-0 grow font-medium">
        {problem}
      </p>
      <button
        type="button"
        aria-label="Close the message"
        onClick={close}
        className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full"
      >
        <X aria-hidden size={22} />
      </button>
    </div>
  );
}

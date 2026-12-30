import { Check } from "lucide-react";

interface RoundCheckProps {
  label: string;
  /** A second line, like the time and the category. */
  detail?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** A to-do with a round box. The whole line can be tapped, and it is a real checkbox for keyboards and screen readers. */
export function RoundCheck({ label, detail, checked, onChange }: RoundCheckProps) {
  return (
    <label className="flex min-h-touch cursor-pointer items-center gap-4 border-b border-line py-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-text text-transparent outline-offset-2 peer-checked:bg-text peer-checked:text-background peer-focus-visible:outline-2">
        <Check aria-hidden size={16} strokeWidth={3} />
      </span>
      <span className="flex min-w-0 flex-col peer-checked:[&>span:first-child]:line-through">
        <span className="font-medium">{label}</span>
        {detail && <span className="text-sm text-quiet-text">{detail}</span>}
      </span>
    </label>
  );
}

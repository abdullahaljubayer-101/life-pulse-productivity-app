interface ProgressBarProps {
  label: string;
  /** From 0 to 1. More than 1 is shown as full. */
  share: number;
}

/** A pill that fills up, on a coloured block. */
export function ProgressBar({ label, share }: ProgressBarProps) {
  const percent = Math.round(Math.min(Math.max(share, 0), 1) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-5 rounded-full border-2 border-on-block p-0.5"
    >
      <div className="h-full rounded-full bg-on-block" style={{ width: `${percent}%` }} />
    </div>
  );
}

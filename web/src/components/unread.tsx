import { unreadText } from "@life-pulse/shared";

/** A small round number. Nothing at all when nothing is new. */
export function Unread({ count, label, className = "" }: { count: number; label: string; className?: string }) {
  if (count === 0) return null;
  return (
    <span className={`flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-on-block px-1.5 text-xs font-semibold text-white ring-2 ring-background ${className}`}>
      <span aria-hidden>{unreadText(count)}</span>
      <span className="sr-only">, {label}</span>
    </span>
  );
}

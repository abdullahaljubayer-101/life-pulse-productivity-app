import { unreadText } from "@life-pulse/shared";

/** A small round number. Nothing at all when nothing is new. Blocks are bright in the dark theme too, so there it stays black. */
export function Unread({ count, label, isOnBlock = false, className = "" }: { count: number; label: string; isOnBlock?: boolean; className?: string }) {
  if (count === 0) return null;
  return (
    <span className={`flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-semibold ${isOnBlock ? "bg-on-block text-white" : "bg-text text-background ring-2 ring-background"} ${className}`}>
      <span aria-hidden>{unreadText(count)}</span>
      <span className="sr-only">, {label}</span>
    </span>
  );
}

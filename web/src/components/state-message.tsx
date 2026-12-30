import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface StateMessageProps {
  icon: LucideIcon;
  title: string;
  text: string;
  /** Speaks up by itself for screen readers. For something that happens while the page is open. */
  isNews?: boolean;
  children?: ReactNode;
}

/** For a page or a part of it that has nothing to show: empty, not built yet, without internet, or with an error. */
export function StateMessage({ icon: Icon, title, text, isNews = false, children }: StateMessageProps) {
  return (
    <div role={isNews ? "status" : undefined} className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-quiet-surface">
        <Icon aria-hidden size={28} />
      </span>
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="max-w-sm text-balance text-quiet-text">{text}</p>
      {children}
    </div>
  );
}

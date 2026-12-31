import type { ReactNode } from "react";

/** One sentence about what has just happened. */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-block bg-quiet-surface px-5 py-4">
      {children}
    </p>
  );
}

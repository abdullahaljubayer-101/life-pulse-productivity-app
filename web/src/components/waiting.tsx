import type { ReactNode } from "react";

/** Fills the window while there is no page to show yet, or none at all. */
export function Waiting({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center p-4">
      <h1 className="sr-only">Life Pulse</h1>
      {children}
    </main>
  );
}

import type { ReactNode } from "react";

/** Something did not work. Screen readers read it at once. */
export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="font-medium text-error">
      {children}
    </p>
  );
}

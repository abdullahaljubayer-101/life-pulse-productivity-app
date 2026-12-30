import type { ReactNode } from "react";
import type { BlockColor } from "./block-colors.ts";
import { blockColors } from "./block-colors.ts";

interface BlockProps {
  color: BlockColor;
  className?: string;
  children: ReactNode;
}

/** The big rounded block that gives the design its name. Text on it is dark in both themes, except on the quiet one. */
export function Block({ color, className = "", children }: BlockProps) {
  return <div className={`rounded-block p-5 ${blockColors[color]} ${className}`}>{children}</div>;
}

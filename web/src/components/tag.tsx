import type { ReactNode } from "react";
import { blockColors, type BlockColor } from "./block-colors.ts";

/** A small word next to something, like "High". */
export function Tag({ color, children }: { color: BlockColor; children: ReactNode }) {
  return <span className={`rounded-full px-3 py-1 text-sm font-semibold ${blockColors[color]}`}>{children}</span>;
}

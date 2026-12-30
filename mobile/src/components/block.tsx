import type { ReactNode } from "react";
import { View } from "react-native";
import { blockColors, type BlockColor } from "./block-colors.ts";

interface BlockProps {
  color: BlockColor;
  className?: string;
  children: ReactNode;
}

/** The big rounded block that gives the design its name. */
export function Block({ color, className = "", children }: BlockProps) {
  return <View className={`rounded-block p-5 ${blockColors[color]} ${className}`}>{children}</View>;
}

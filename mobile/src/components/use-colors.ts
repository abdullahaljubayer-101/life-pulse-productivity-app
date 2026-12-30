import { colors, textOnBlock } from "@life-pulse/shared";
import { useColorScheme } from "react-native";

/** The colours of the theme that the phone uses now, for icons. Everything else uses class names. */
export function useColors() {
  const theme = useColorScheme() === "dark" ? "dark" : "light";
  return { ...colors[theme], onBlock: textOnBlock, white: "#ffffff" };
}

export type IconColor = keyof ReturnType<typeof useColors>;

import { Text, type TextProps } from "react-native";

const weights = { regular: "font-sans", medium: "font-medium", semibold: "font-semibold", bold: "font-bold" };

const textColors = {
  text: "text-text",
  quiet: "text-quiet-text",
  /** On a coloured block, where text is dark in both themes. */
  block: "text-on-block",
  white: "text-white",
  /** On something that has the colour of the text. */
  inverse: "text-background",
  error: "text-error",
};

interface AppTextProps extends TextProps {
  weight?: keyof typeof weights;
  color?: keyof typeof textColors;
}

export type TextColor = keyof typeof textColors;

/** Every text of the app. It always has our font, because React Native does not hand a font down to its children. */
export function AppText({ weight = "regular", color = "text", className = "text-base", ...props }: AppTextProps) {
  return <Text {...props} className={`${weights[weight]} ${textColors[color]} ${className}`} />;
}

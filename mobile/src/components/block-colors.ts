import type { TextColor } from "./app-text.tsx";

/** Written out, because Tailwind only finds whole class names. */
export const blockColors = {
  todos: "bg-todos",
  habits: "bg-habits",
  money: "bg-money",
  groups: "bg-groups",
  projects: "bg-projects",
  quietSurface: "bg-quiet-surface",
} as const;

export type BlockColor = keyof typeof blockColors;

/** Text and icons on a coloured block are dark in both themes. The quiet block follows the theme. */
export const textOn = (color: BlockColor) => (color === "quietSurface" ? "text" : "block") satisfies TextColor;
export const iconOn = (color: BlockColor) => (color === "quietSurface" ? "text" : "onBlock");

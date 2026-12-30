/** Written out, because Tailwind only finds whole class names. */
export const blockColors = {
  todos: "bg-todos text-on-block",
  habits: "bg-habits text-on-block",
  money: "bg-money text-on-block",
  groups: "bg-groups text-on-block",
  projects: "bg-projects text-on-block",
  quietSurface: "bg-quiet-surface text-text",
} as const;

export type BlockColor = keyof typeof blockColors;

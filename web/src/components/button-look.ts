const looks = {
  /** The most important thing on a page. */
  primary: "bg-text text-background",
  /** Next to a primary button. */
  outline: "border-2 border-text text-text",
  quiet: "bg-quiet-surface text-text",
  /** Leads to something that nobody can undo, and asks first. */
  "quiet-danger": "bg-quiet-surface text-error",
  /** Small, on the bar of the demo, which has the colour of the text. */
  inverted: "border-2 border-background text-background",
  /** Pink, for signing up. */
  groups: "bg-groups text-on-block",
  /** For something that nobody can undo. */
  danger: "bg-error text-background",
  /** The same two on a coloured block, where text is dark in both themes. */
  "block-primary": "bg-on-block text-white",
  "block-outline": "border-2 border-on-block text-on-block",
} as const;

export type ButtonLook = keyof typeof looks;

export function buttonClass(look: ButtonLook, className = ""): string {
  return `inline-flex min-h-touch cursor-pointer items-center justify-center gap-2 rounded-full py-2.5 text-center font-semibold transition-opacity hover:opacity-85 disabled:cursor-default disabled:opacity-50 ${look === "inverted" ? "px-4 text-sm" : "px-6"} ${looks[look]} ${className}`;
}

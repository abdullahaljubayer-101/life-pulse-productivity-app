import { colors, sizes, textOnBlock, type ColorName } from "./tokens.ts";

export type Rules = Record<string, Record<string, string | Record<string, string>>>;

const names = Object.keys(colors.light) as ColorName[];
const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

export function themeVariables(theme: keyof typeof colors): Record<string, string> {
  return Object.fromEntries(names.map((name) => [`--${kebab(name)}`, colors[theme][name]]));
}

/**
 * One Tailwind plugin for both apps, so a colour is written down only once.
 * It is a plain object because the phone app uses Tailwind 3 and the web app Tailwind 4, and both understand this form.
 */
const blocksTheme = {
  handler: ({ addBase }: { addBase: (rules: Rules) => void }) => {
    addBase({
      ":root": themeVariables("light"),
      "@media (prefers-color-scheme: dark)": { ":root": themeVariables("dark") },
    });
  },
  config: {
    theme: {
      extend: {
        colors: {
          ...Object.fromEntries(names.map((name) => [kebab(name), `var(--${kebab(name)})`])),
          "on-block": textOnBlock,
        },
        borderRadius: { block: `${sizes.blockRadius}px` },
        minHeight: { touch: `${sizes.touchTarget}px` },
      },
    },
  },
};

export default blocksTheme;

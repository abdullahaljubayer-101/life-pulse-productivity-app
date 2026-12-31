import blocksTheme, { themeVariables, type Rules } from "./tailwind.ts";

/** The web app can also show the other theme than the device. `data-theme` on the page says which one, see theme.js. */
const webTheme = {
  ...blocksTheme,
  handler: ({ addBase }: { addBase: (rules: Rules) => void }) => {
    const light = { ...themeVariables("light"), "color-scheme": "light" };
    const dark = { ...themeVariables("dark"), "color-scheme": "dark" };
    addBase({
      ":root": light,
      "@media (prefers-color-scheme: dark)": { ":root:not([data-theme=light])": dark },
      ":root[data-theme=dark]": dark,
    });
  },
};

export default webTheme;

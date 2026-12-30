import { join } from "node:path";
import postcss from "postcss";
import tailwind, { type Config } from "tailwindcss";
import { blockColors } from "../../src/components/block-colors.ts";

const project = join(__dirname, "../..");

/** Every style that the finished app has, made from the real settings and the real code. */
async function buildStyles(): Promise<string> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- the settings are an old kind of module
  const settings = require("../../tailwind.config.js") as Config;
  const content = (settings.content as string[]).map((path) => join(project, path));
  const { css } = await postcss([tailwind({ ...settings, content })]).process("@tailwind utilities", { from: undefined });
  return css;
}

// A colour that Tailwind does not find gives no error. The block is just not there.
it("has a colour for each kind of block", async () => {
  const styles = await buildStyles();
  const missing = Object.values(blockColors).filter((name) => !styles.includes(`.${name} {`));
  expect(missing).toEqual([]);
});

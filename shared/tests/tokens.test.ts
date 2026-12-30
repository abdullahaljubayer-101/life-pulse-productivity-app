import { expect, test } from "vitest";
import { colors, textOnBlock } from "../src/index.ts";

const blocks = ["todos", "habits", "money", "groups", "projects", "leaveCall"] as const;

/** Contrast as WCAG 2.2 defines it. Normal text needs 4.5. */
function contrast(first: string, second: string): number {
  const [light, dark] = [brightness(first), brightness(second)].sort((a, b) => b - a) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

function brightness(hex: string): number {
  const [red, green, blue] = [1, 3, 5]
    .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

for (const theme of ["light", "dark"] as const) {
  test.each(blocks)(`text on a block is easy to read, ${theme}: %s`, (block) => {
    expect(contrast(colors[theme][block], textOnBlock)).toBeGreaterThanOrEqual(4.5);
  });

  test(`an error is easy to read, ${theme}`, () => {
    expect(contrast(colors[theme].background, colors[theme].error)).toBeGreaterThanOrEqual(4.5);
  });

  test.each(["background", "quietSurface"] as const)(`text is easy to read, ${theme}: %s`, (surface) => {
    expect(contrast(colors[theme][surface], colors[theme].text)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colors[theme][surface], colors[theme].quietText)).toBeGreaterThanOrEqual(4.5);
  });
}

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { heightFor, pages, pictureWidths, themes, widths } from "../pages.ts";
import { savedAs } from "../people.ts";

for (const theme of themes) {
  for (const [name, { path, as, prepare, expected }] of Object.entries(pages)) {
    test(`${name}, ${theme}: fits every width and is accessible`, async ({ browser, browserName }) => {
      const context = await browser.newContext({ storageState: as && savedAs[as] });
      const page = await context.newPage();
      const problems = collectProblems(page);
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(page.getByText("Waking up the server.")).toBeHidden();
      await prepare?.(page);
      await page.evaluate(() => document.fonts.ready);

      for (const width of widths) {
        await page.setViewportSize({ width, height: heightFor(width) });
        expect(await tooWide(page), `sideways scrolling at ${width} px`).toEqual([]);
        expect(await smallTargets(page), `too small to tap at ${width} px`).toEqual([]);
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`), `at ${width} px`).toEqual([]);

        if (browserName === "chromium" && pictureWidths.includes(width)) {
          await page.screenshot({ path: `screenshots/${theme}-${width}/${name}.png`, fullPage: true });
        }
      }

      // Somebody with weak eyes can make the text twice as big.
      await page.setViewportSize({ width: 375, height: heightFor(375) });
      await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
      expect(await tooWide(page), "sideways scrolling with big text").toEqual([]);

      expect(problems.filter((problem) => !expected?.test(problem))).toEqual([]);
      await context.close();
    });
  }
}

/** Chrome on Android needs this word for its keyboard. Safari does not know it, says so, and goes on. */
const harmless = /^Viewport argument key "interactive-widget" not recognized/;

/** Errors in the console, for example when a page breaks a rule of the Content-Security-Policy. */
function collectProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && !harmless.test(message.text())) problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));
  return problems;
}

/** What makes the page scroll sideways. */
const tooWide = (page: Page) =>
  page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    if (scrollWidth <= clientWidth) return [];
    const guilty = [...document.body.querySelectorAll("*")].filter((el) => el.getBoundingClientRect().right > clientWidth);
    return [`${scrollWidth - clientWidth} px too wide`, ...guilty.map((element) => element.outerHTML.slice(0, 120))];
  });

/** Buttons and links under 44 px. A link inside a sentence is as high as its line, which is fine. */
const smallTargets = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("a, button, input:not(.sr-only)")]
      .filter((element) => element.checkVisibility() && !element.closest("p") && !element.classList.contains("sr-only"))
      .filter((element) => element.getBoundingClientRect().height < 43.5)
      .map((element) => element.textContent || element.outerHTML),
  );
